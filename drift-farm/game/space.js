// 도입부의 우주: 행성·고리·대기 셰이더, 우주선 외판, 우주 공간 환경맵. 도트나 계단 없이 화면 해상도로 그린다
import * as THREE from 'three';
import { realNew } from './look.js';
const N3 = `float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), u = fract(p); u = u*u*(3.-2.*u); return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), u.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), u.x), u.y), mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), u.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), u.x), u.y), u.z); }
float fb(vec3 p, int o){ float a = 0., w = .5; for (int i = 0; i < 8; i++) { if (i >= o) break; a += vn(p) * w; p = p.yzx * 2.03 + 1.7; w *= .5; } return a; }`;
export const SUN = new THREE.Vector3(-420, 420, 160).normalize();
const VS = 'varying vec3 vP, vW, vNw; void main(){ vP = normalize(position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vNw = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';

// 푸른 바다 행성: 깊은 바다, 흩어진 섬, 소용돌이 구름과 그 그림자, 대기, 밤낮 경계. f: 무늬의 잔 정도(가까이 볼수록 크게)
export function oceanPlanet(r, o = {}) {
  const f = o.f ?? 1, g = new THREE.Group(), sun = { value: (o.sun || SUN).clone() };
  const m = new THREE.ShaderMaterial({ uniforms: { sun, uB: { value: o.b ?? 3.2 }, uBurn: { value: 0 } }, vertexShader: VS, fragmentShader: `varying vec3 vP, vW, vNw; uniform vec3 sun; uniform float uB, uBurn; ${N3}
    float cloud(vec3 p){ vec3 q = p * ${(3.2 * f).toFixed(2)}; vec3 w = vec3(fb(q * 1.1 + 3., 4), fb(q * 1.1 + 11., 4), fb(q * 1.1 + 23., 4)) - .5; q += w * 2.6; q.y *= 1.5; float big = fb(q, 7), tex = fb(q * 6. + w * 5., 5); float c = smoothstep(.50, .74, big + (tex - .5) * .34); c += smoothstep(.56, .72, tex) * smoothstep(.38, .52, big) * .35; return clamp(c, 0., 1.); }
    void main(){ vec3 N = normalize(vNw), V = normalize(cameraPosition - vW), p = normalize(vP); float nl = dot(N, sun), day = smoothstep(-.10, .28, nl), nv = max(dot(N, V), 0.);
      float deep = fb(p * ${(9 * f).toFixed(1)}, 5), land = smoothstep(.655, .67, fb(p * ${(5 * f).toFixed(1)} + 7.3, 7)); vec3 sea = mix(vec3(.004, .018, .045), vec3(.008, .045, .075), deep); sea = mix(sea, vec3(.02, .14, .14), smoothstep(.625, .66, fb(p * ${(5 * f).toFixed(1)} + 7.3, 7)));
      vec3 c = mix(sea, mix(vec3(.05, .07, .025), vec3(.16, .13, .08), fb(p * ${(30 * f).toFixed(1)}, 4)), land); vec3 H = normalize(sun + V); float nh = max(dot(N, H), 0.); c *= uB * max(nl, 0.); c += vec3(1., .9, .75) * uB * (pow(nh, 220.) * 1.1 + pow(nh, 28.) * .06) * (1. - land) * step(0., nl);
      vec3 t = normalize(sun - N * nl); float cl = cloud(p), sh = cloud(normalize(p + (sun - p * dot(sun, p)) * ${(.006 / Math.sqrt(f)).toFixed(4)})); c *= 1. - sh * .55;
      vec3 warm = mix(vec3(1., .42, .18), vec3(1.), smoothstep(.0, .30, nl)); float relief = clamp(1. + (cl - sh) * 1.4, .35, 1.6); c = mix(c, vec3(.78) * uB * (max(nl, 0.) * .85 + .03 * day) * relief * warm * .55, cl * .96);
      float air = pow(1. - nv, 2.6); c = mix(c, vec3(.16, .36, .82) * uB * day * .42, clamp(air * .9 + .07, 0., 1.) * day); c += vec3(1., .38, .10) * uBurn * pow(1. - nv, 7.);
      gl_FragColor = vec4(c, 1.); }` });
  const body = new THREE.Mesh(new THREE.SphereGeometry(r, 160, 96), m), k = o.air ?? 1.03; g.add(body);
  // 대기 테두리: 시선이 스치는 높이로 두께를 잰다
  const am = new THREE.ShaderMaterial({ uniforms: { sun, uB: { value: (o.b ?? 3.2) }, uR: { value: new THREE.Vector2(r, r * k) }, uC: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, vertexShader: VS,
    fragmentShader: `varying vec3 vP, vW, vNw; uniform vec3 sun, uC; uniform vec2 uR; uniform float uB; void main(){ vec3 rd = normalize(vW - cameraPosition), oc = uC - cameraPosition; float tm = dot(oc, rd); vec3 q = cameraPosition + rd * tm - uC; float h = (length(q) - uR.x) / (uR.y - uR.x); if (h < 0. || h > 1.) discard; float d = exp(-h * 5.5) * smoothstep(1., .7, h), s = dot(normalize(q), sun), day = smoothstep(-.15, .35, s); vec3 c = mix(vec3(1., .40, .14), vec3(.22, .46, 1.), smoothstep(-.05, .35, s + h * .3)); gl_FragColor = vec4(c * d * day * uB * .42, 1.); }` });
  const air = new THREE.Mesh(new THREE.SphereGeometry(r * k, 160, 96), am); air.onBeforeRender = () => air.getWorldPosition(am.uniforms.uC.value); g.add(air); g.userData = { body, m, spin: a => { body.rotation.y = a; } }; return g;
}
// 고리 두른 가스 행성
export function gasPlanet(r, rIn, rOut) {
  const g = new THREE.Group(), sun = { value: SUN.clone() }, uC = { value: new THREE.Vector3() }, uN = { value: new THREE.Vector3(0, 1, 0) }, uRR = { value: new THREE.Vector2(rIn, rOut) }, band = `float ringA(float x){ float a = smoothstep(.0, .03, x) * smoothstep(1., .97, x); float n = vn(vec3(x * 38., 1., 2.)) * .6 + vn(vec3(x * 170., 4., 2.)) * .4; a *= .25 + .9 * smoothstep(.2, .7, n); a *= 1. - .93 * smoothstep(.012, .008, abs(x - .62)); a *= mix(1., .35, smoothstep(.22, .0, x)); return clamp(a, 0., 1.); }`;
  const m = new THREE.ShaderMaterial({ uniforms: { sun, uC, uN, uRR }, vertexShader: VS, fragmentShader: `varying vec3 vP, vW, vNw; uniform vec3 sun, uC, uN; uniform vec2 uRR; ${N3} ${band}
    void main(){ vec3 N = normalize(vNw), V = normalize(cameraPosition - vW), p = normalize(vP); float nl = dot(N, sun), y = p.y; vec3 q = p * vec3(3., 14., 3.); float w = fb(q * 1.4, 5) - .5, w2 = fb(p * vec3(9., 46., 9.) + w * 4., 5) - .5; float b = y * 9. + w * .55 + w2 * .16;
      float s1 = vn(vec3(b * 1.3, 3., 7.)), s2 = vn(vec3(b * 4.1, 9., 1.)), s3 = vn(vec3(b * 13., 2., 5.)); float v = s1 * .5 + s2 * .32 + s3 * .18 + w2 * .25; vec3 c = mix(vec3(.20, .085, .035), vec3(.55, .33, .16), smoothstep(.25, .5, v)); c = mix(c, vec3(.78, .64, .45), smoothstep(.48, .72, v)); c = mix(c, vec3(.42, .36, .32), smoothstep(.65, 1., abs(y)) * .7);
      float lim = pow(max(dot(N, V), 0.), .35); vec3 warm = mix(vec3(1., .5, .25), vec3(1.), smoothstep(0., .3, nl)); float t = dot(uC - vW, uN) / dot(sun, uN), sh = 0.; if (t > 0.) { float x = (length(vW + sun * t - uC) - uRR.x) / (uRR.y - uRR.x); if (x > 0. && x < 1.) sh = ringA(x) * .8; }     // 고리가 드리운 그림자
      c *= max(nl, 0.) * 1.9 * lim * warm * (1. - sh); c += vec3(.5, .3, .15) * pow(1. - max(dot(N, V), 0.), 4.) * smoothstep(-.1, .4, nl) * .35; gl_FragColor = vec4(c, 1.); }` });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 160, 96), m));
  const rm = new THREE.ShaderMaterial({ uniforms: { sun, uC, uN, uRR, uR: { value: r } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: `varying vec3 vP, vW, vNw; uniform vec3 sun, uC; uniform vec2 uRR; uniform float uR; ${N3} ${band}
    void main(){ vec3 d = vW - uC; float x = (length(d) - uRR.x) / (uRR.y - uRR.x), a = ringA(x); float near = length(vW - cameraPosition); a *= .82 + .3 * (vn(vW * .22) - .5) * smoothstep(900., 100., near); vec3 c = mix(vec3(.42, .33, .24), vec3(.72, .63, .52), vn(vec3(x * 60., 7., 3.))); float al = dot(d, sun), per = length(d - sun * al), sh = al < 0. ? smoothstep(uR * .985, uR * 1.02, per) : 1.; vec3 V = normalize(cameraPosition - vW); float ph = .55 + .6 * pow(max(dot(-V, sun), 0.), 3.); gl_FragColor = vec4(c * 1.5 * ph * (.02 + .98 * sh), a * .92); }` });
  const ring = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 256, 1), rm); g.add(ring); g.userData = { ring, place() { g.updateMatrixWorld(true); g.getWorldPosition(uC.value); uN.value.set(0, 0, 1).transformDirection(ring.matrixWorld); if (uN.value.dot(SUN) < 0) uN.value.negate(); } }; return g;
}
// 우주 공간 환경맵: 검은 하늘에 해와 행성빛. 금속 외판이 이것을 비춘다
export function spaceEnv(R) {
  const s = new THREE.Scene(), ball = (r, c, k, p) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(k), fog: false })); m.position.set(...p); s.add(m); };
  s.background = new THREE.Color(.006, .007, .010); ball(3.2, [1, .94, .85], 14, [-12, 12, 4.6]); ball(7, [.25, .45, .9], .55, [14, -7, -10]); ball(9, [.5, .55, .7], .10, [0, -16, 4]); ball(4, [.7, .75, .9], .5, [10, 9, 12]);
  const pm = new THREE.PMREMGenerator(R), t = pm.fromScene(s, .02).texture; pm.dispose(); return t;
}
// 우주선 외판: 사진 금속 질감 + 이어 붙인 판의 이음매·리벳·판마다 다른 색과 광택. win: 거주 구역 창
export function hullMat(color, o = {}) {
  const m = realNew('metal', { m: 22, metal: (o.metal ?? .55) * .7, rough: 1, tint: '#ffffff', vary: .10, emissive: '#000000' }), f0 = m.onBeforeCompile; m.color.copy(color); m.defines = { ...m.defines, NO_WEATHER: 1 };
  m.onBeforeCompile = sh => { f0(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec3 hA = abs(normalize(rO)); vec2 hU = hA.x > hA.y && hA.x > hA.z ? rL.zy : hA.y > hA.z ? rL.xz : rL.xy; float hWin = 0.;\n#include <map_fragment>')
    .replace('float roughnessFactor = clamp(roughness * rRo, .04, 1.);', `float roughnessFactor = clamp(roughness * rRo, .04, 1.);
 diffuseColor.rgb = mix(diffuseColor.rgb * 2.6, diffuse * 1.15, .45);
 { vec2 S = vec2(${(o.p ?? 13).toFixed(1)}, ${((o.p ?? 13) * .62).toFixed(1)}); vec2 u = hU / S; float row = floor(u.y); u.x += rh(vec2(row, 3.)) * .8; vec2 id = vec2(floor(u.x), row), f = fract(u), d = min(f, 1. - f) * S; float fw = max(fwidth(hU.x) + fwidth(hU.y), .02), seam = 1. - smoothstep(.10, .10 + fw, min(d.x, d.y)); float r1 = rh(id + 1.7), r2 = rh(id * 1.3 + 9.);
   diffuseColor.rgb *= (.78 + .40 * r1) * (1. - seam * .72 / (1. + fw * 3.)); roughnessFactor = clamp(roughnessFactor * (.55 + .75 * r2), .16, 1.); if (r2 > .86) diffuseColor.rgb *= vec3(.62, .60, .60);
   float grime = rn(hU * vec2(.05, .35)) * .6 + rn(hU * vec2(.3, 1.4)) * .4; diffuseColor.rgb *= mix(1., .62, smoothstep(.45, .8, grime) * .7);
   ${o.win ? `vec2 w = hU / vec2(3.4, 5.2), wi = floor(w), wf = abs(fract(w) - .5) * vec2(3.4, 5.2); float a = max(wf.x - .42, wf.y - .62), k = rh(wi + 5.); hWin = (1. - smoothstep(0., max(fwidth(hU.x), .05), a)) * step(.38, k); diffuseColor.rgb *= 1. - hWin * .9; roughnessFactor = mix(roughnessFactor, .12, hWin); hWin *= .25 + 1.1 * fract(k * 7.3);` : ''} }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1., .66, .32) * hWin * 1.6;'); };
  m.customProgramCacheKey = () => 'hull' + (o.win ? 1 : 0) + (o.p ?? 13); return m;
}
// 원자로 심: 유리관 안에서 휘도는 플라즈마
export function plasmaMat(a = [.10, .75, 1], b = [.85, 1, 1]) {
  return new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: new THREE.Vector3(...a) }, b: { value: new THREE.Vector3(...b) } }, vertexShader: 'varying vec3 vO, vN, vV; void main(){ vO = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec3 vO, vN, vV; uniform float t; uniform vec3 a, b; ${N3} void main(){ float an = atan(vO.z, vO.x); vec3 p = vec3(cos(an + vO.y * .35) * 1.3, vO.y * .55 - t * 1.6, sin(an + vO.y * .35) * 1.3); float w = fb(p * 1.6 + fb(p * 2.3 - t * .7, 4) * 2.2, 6); float fil = pow(1. - abs(w - .5) * 2., 9.), nv = abs(dot(normalize(vN), normalize(vV))); vec3 c = a * (.05 + .40 * smoothstep(.35, .8, w)) + b * fil * fil * 1.5; c *= .35 + 1.1 * pow(nv, 1.6); c += a * pow(1. - nv, 3.) * .9; gl_FragColor = vec4(c, 1.); }` });
}
