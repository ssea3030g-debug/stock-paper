// Atmosphere pieces: sky, stars, sea surface, particles (fireflies/dust/sparks/rain), volumetric light shafts, firelight flicker
import * as THREE from 'three';
import { h2, mulberry } from './px.js';

export const flick = (t, s = 0) => 1 + .09 * Math.sin(t * 13.1 + s) + .06 * Math.sin(t * 23.7 + s * 2.1) + .05 * Math.sin(t * 7.3 + s * 3.3);

// —— Sky dome: gradient, sun/moon disc with its glow, haze that thickens toward the sun near the horizon, and two layers of
// drifting clouds lit from the sun's side (pixel-stepped like the rest). Not affected by fog, but the horizon melts into the fog colour
// so the far sea and the sky meet without a seam ——
export function sky(o = {}) {
  const u = {
    top: { value: new THREE.Color(o.top ?? '#070b1c') }, mid: { value: new THREE.Color(o.mid ?? '#16254a') }, hor: { value: new THREE.Color(o.hor ?? '#3a5270') },
    moonDir: { value: (o.moonDir ?? new THREE.Vector3(-.3, .35, -1)).clone().normalize() }, moonCol: { value: new THREE.Color(o.moonCol ?? '#dfe8ff') }, moonI: { value: o.moonI ?? 1 },
    k: { value: 1 }, t: { value: 0 }, cov: { value: o.cov ?? 0 }, cLit: { value: new THREE.Color(o.cLit ?? '#f0a090') }, cDark: { value: new THREE.Color(o.cDark ?? '#3a2a5a') },
    fogC: { value: new THREE.Color(o.fogC ?? o.hor ?? '#3a5270') }, haze: { value: o.haze ?? 0 }, disc: { value: o.disc ?? 0 }, gloom: { value: 0 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize((modelMatrix * vec4(position,0.)).xyz); vec4 p = projectionMatrix * viewMatrix * vec4((modelMatrix*vec4(position,1.)).xyz,1.); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vD; uniform vec3 top, mid, hor, moonCol, cLit, cDark, fogC; uniform vec3 moonDir; uniform float moonI, k, t, cov, haze, disc, gloom;
      float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a = 0., w = .5; for (int i = 0; i < 5; i++) { a += n(p) * w; p = p * 2.07 + vec2(1.7, 9.2); w *= .5; } return a; }
      void main(){ vec3 D = normalize(vD); float y = D.y; vec3 c = y > .18 ? mix(mid, top, smoothstep(.18, .75, y)) : mix(hor, mid, smoothstep(-.02, .18, y));
        float d = max(dot(D, moonDir), 0.);
        // haze: the low sky around the sun glows (forward scattering), strongest just above the horizon
        c += moonCol * moonI * haze * (pow(d, 6.) * .35 + pow(d, 24.) * .35) * (1. - smoothstep(0., .45, y));
        // clouds on a flat ceiling above the sea: big drifting banks + finer cells, lit on the side toward the sun
        float cloudA = 0.;
        if (y > 0. && cov > .01) {
          vec2 uv = D.xz / (y + .1) * .55; vec2 wnd = vec2(t * .012, t * .004);
          float base = fbm(uv * .55 + wnd) * .7 + fbm(uv * 1.6 - wnd * 1.7 + 4.) * .3;
          float th = .78 - cov * .5; float dens = smoothstep(th, th + .12 + cov * .12, base);
          vec2 sd = normalize(moonDir.xz + 1e-4) * .22; float toward = fbm((uv + sd) * .55 + wnd) * .7 + fbm((uv + sd) * 1.6 - wnd * 1.7 + 4.) * .3;
          float lit = clamp(.62 + (base - toward) * 4.5, 0., 1.);                      // the side facing the sun is lighter, the far side in shade
          lit = floor(lit * 4. + .5) / 4.; dens = floor(dens * 4. + .5) / 4.;          // stepped like the pixel art below
          vec3 cc = mix(cDark, cLit, lit * (1. - gloom * .55));
          float rim = pow(d, 14.) * (1. - smoothstep(.25, .9, dens)) * step(.01, dens);        // thin edges round the sun glow through
          cc += moonCol * moonI * (rim * 1.6 + pow(d, 5.) * .25 * lit);
          cloudA = dens * smoothstep(.0, .06, y) * (.92 + gloom * .08);
          c = mix(c, cc, cloudA);
        }
        // the disc and its glare, dimmed behind cloud
        float vis = 1. - cloudA * .92;
        c += moonCol * (smoothstep(.99955 - disc * .00025, .99975 - disc * .0002, d) * 5. + pow(d, 900.) * 3. + pow(d, 60.) * .25 + pow(d, 8.) * .06) * moonI * vis;
        // below / at the horizon: the same colour as the sea's fog, so the two meet without a line
        c = mix(c, fogC, (1. - smoothstep(-.03, .07 + haze * .03, y)) * .92);
        gl_FragColor = vec4(c * k, 1.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), m); mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, u };
}

// —— Stars: square pixel dots, twinkling ——
export function stars(n = 600, seed = 3, o = {}) {
  const R = mulberry(seed), pos = [], ph = [];
  for (let i = 0; i < n; i++) { const a = R() * Math.PI * 2, y = .08 + Math.pow(R(), .8) * .9, r = Math.sqrt(1 - y * y); pos.push(Math.cos(a) * r * 800, y * 800, Math.sin(a) * r * 800); ph.push(R() * 10, .4 + R() * R() * 1.6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 2));
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 1 }, px: { value: o.px ?? 3 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec2 ph; uniform float t, px; varying float vA; void main(){ vec4 p = projectionMatrix * viewMatrix * vec4(position,1.); gl_Position = p.xyww; vA = ph.y * (.65 + .35 * sin(t * (1.5 + ph.x * .3) + ph.x * 7.)); gl_PointSize = px * (ph.y > 1.3 ? 2. : 1.); }`,
    fragmentShader: `varying float vA; uniform float k; void main(){ gl_FragColor = vec4(vec3(.8,.87,1.) * vA * k, 1.); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = -9; return p;
}

// —— Swell: a few long Gerstner waves shared by the sea shader and the JS that floats things on it ——
// [direction (rad), wavelength (m), share of the height, phase]. Speeds follow deep water: c = sqrt(g/k)
// swell v3: eight trains from long rollers to short chop; each train comes in sets (a slow group envelope travelling at half its speed)
// and is short-crested (a sideways envelope), and Gerstner shift sharpens crests and flattens troughs as the swell grows
export const WAVES = [[.30, 44, .26, 0], [.12, 29, .30, 1.7], [.55, 19, .22, 4.1], [-.25, 12.5, .16, 2.3], [.95, 8.3, .12, 5.2], [-.7, 5.6, .08, .9], [1.4, 3.9, .05, 3.3], [.2, 2.7, .035, 6.0]];
const WSUM = WAVES.reduce((a, w) => a + w[2], 0), SWA = .5, QG = 2.2, QJ = .85;   // SWA: metres of height per unit of swell; QG: crest sharpness cap; QJ: keep crests from folding over
const W_ = WAVES.map(([a, L, s, f], i) => { const k = 6.2832 / L, w = Math.sqrt(9.8 * k), kg = k / 8, kl = k / 5, gA = L > 15 ? .38 : L > 6 ? .3 : .2;
  return { dx: Math.cos(a), dz: Math.sin(a), k, w, s, f, L, kg, wg: .5 * w * kg / k, fg: f * 2.3 + i, gA, kl, wl: .12 * w * kl / k, fl: f * 1.7 + i * 2.1, lA: .3 }; });
const KS = W_.reduce((a, w) => a + w.k * w.s, 0);   // slope sum at unit height, keeps whitecap thresholds where they were
// GLSL for one train's envelope at X (pre-shift position)
const envG = w => `(1. + ${w.gA.toFixed(2)} * sin(${w.kg.toFixed(5)} * dot(vec2(${w.dx.toFixed(5)}, ${w.dz.toFixed(5)}), X0) - ${w.wg.toFixed(5)} * t + ${w.fg.toFixed(3)})) * (1. + ${w.lA.toFixed(2)} * sin(${w.kl.toFixed(5)} * dot(vec2(${(-w.dz).toFixed(5)}, ${w.dx.toFixed(5)}), X0) - ${w.wl.toFixed(5)} * t + ${w.fl.toFixed(3)}))`;
const phG = w => `${w.k.toFixed(5)} * dot(vec2(${w.dx.toFixed(5)}, ${w.dz.toFixed(5)}), X0) - ${w.w.toFixed(5)} * t + ${w.f.toFixed(3)}`;
// —— Sea surface (v2, smooth): swell + wind ripples, Fresnel sky, sun road and glitter, see-through shallows, foam, lantern streaks ——
export function sea(size = 600, o = {}) {
  const N = 8;
  const u = {
    t: { value: 0 }, ppm: { value: o.ppm ?? 10 }, deep: { value: new THREE.Color(o.deep ?? '#050c18') }, shallow: { value: new THREE.Color(o.shallow ?? '#112640') },
    crest: { value: new THREE.Color(o.crest ?? '#3a6286') }, camPos: { value: new THREE.Vector3() },
    lp: { value: [...Array(N)].map(() => new THREE.Vector3()) }, lc: { value: [...Array(N)].map(() => new THREE.Vector3()) }, nL: { value: 0 },
    fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, calm: { value: 0 }, bright: { value: 1 },
    rp: { value: new THREE.Vector3(0, 0, 0) }, ra: { value: 0 }, rh: { value: new THREE.Vector2(0, 0) }, rk: { value: 1 }, fl: { value: [...Array(6)].map(() => new THREE.Vector4(0, 0, 0, 0)) }, isl: { value: [...Array(4)].map(() => new THREE.Vector4(0, 0, 0, 0)) }, isp: { value: [...Array(4)].map(() => new THREE.Vector4(0, 0, 0, 0)) }, vd: { value: new THREE.Vector2(0, 1) }, spd: { value: 0 }, sw: { value: .6 }, ldir: { value: new THREE.Vector3(.4, .7, .3) }, skyHor: { value: new THREE.Color('#c9746a') }, skyMid: { value: new THREE.Color('#3a2c62') }, sunCol: { value: new THREE.Color('#ffd0e0') }, sunI: { value: .5 }, rain: { value: 0 }, gloom: { value: 0 }, foamCol: { value: new THREE.Color(o.foam ?? '#d8d0f4') },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec3 vW; varying vec2 vX; varying float vFog, vQ; uniform float t, sw; uniform vec4 isl[4]; uniform vec4 isp[4];
      void main(){ vec4 w = modelMatrix * vec4(position,1.);
        // swell lifts the whole surface; damped in the shallows around islands, short waves fade where the mesh gets coarse
        float dS = 99.; for (int j = 0; j < 4; j++) { vec4 I = isl[j]; if (I.z <= 0.) continue; vec2 d = w.xz - I.xy; float an = atan(d.y, d.x); vec4 ph = isp[j];
          dS = min(dS, length(d) - I.z * (1. + .12 * sin(3. * an + ph.x) + .08 * sin(5. * an + ph.y) + .05 * sin(9. * an + ph.z))); }
        float A = sw * ${SWA.toFixed(2)} * (.3 + .7 * smoothstep(-2., 18., dS)); float dc = length(w.xz - (modelMatrix * vec4(0.,0.,0.,1.)).xz); vec2 X0 = w.xz; vec2 H = vec2(0.); float Y = 0., S = 0.;
        ${W_.map(w => `{ float lod = 1. - smoothstep(${(w.L * 5).toFixed(1)}, ${(w.L * 10).toFixed(1)}, dc); float ph = ${phG(w)}; float a = A * ${w.s.toFixed(3)} * lod * ${envG(w)}; Y += a * sin(ph); H += a * vec2(${w.dx.toFixed(5)}, ${w.dz.toFixed(5)}) * cos(ph); S += ${w.k.toFixed(5)} * a; }`).join('\n        ')}
        float Q = min(${QG.toFixed(2)}, ${QJ.toFixed(2)} / max(S, 1e-4)); vQ = Q; vX = X0; w.xz += H * Q; w.y += Y; vW = w.xyz; vec4 mv = viewMatrix * w; vFog = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying vec3 vW; varying vec2 vX; varying float vFog, vQ; uniform float t, ppm, nL, fogDensity, calm, bright, ra, spd, rk, sw, sunI, rain, gloom; uniform vec3 ldir, skyHor, skyMid, sunCol; uniform vec3 deep, shallow, crest, camPos, fogColor, rp, foamCol; uniform vec2 rh, vd; uniform vec4 fl[6]; uniform vec4 isl[4]; uniform vec4 isp[4]; uniform vec3 lp[${N}]; uniform vec3 lc[${N}];
      float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }   // sin-free hash: phone GPUs lose precision in sin() of big numbers and the noise breaks into squares
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float aa(float e, float x){ float fw = fwidth(x) * .75 + 1e-4; return smoothstep(e - fw, e + fw, x); }   // a step with soft, screen-sized edges (no jaggies now that the water is smooth)
      // short wind ripple with an analytic slope: amplitude a (m), wavelength L (m), direction d, faded out before it would shimmer
      vec2 rip(vec2 X, vec2 d, float L, float a, float warp, float dist, float t){ float k = 6.2832 / L; float ph = k * dot(d, X) - sqrt(9.8 * k) * t + warp; return a * k * cos(ph) * d * (1. - smoothstep(L * 10., L * 34., dist)); }
      void main(){
        // smooth water (v2): continuous light, small wind ripples on top of the swell, real Fresnel sky, see-through shallows at the shore
        vec2 X = vW.xz;
        float dist = length(vW - camPos);
        vec3 V = normalize(camPos - vW);
        float amp = 1. - calm * .7;
        float tc = t * .55;
        float w = n(X * vec2(.35, 1.4) + vec2(tc * .25, tc * .06)) * .6 + n(X * vec2(.8, 2.6) - vec2(tc * .18, -tc * .1) + 13.) * .4;   // slow patchy field: calmer and choppier patches
        // —— contact with floating things ——
        vec2 rd = X - rp.xz; float rc = cos(ra), rs = sin(ra); float rr2 = rk > .5 ? 0. : rh.x * .92; vec2 q = abs(vec2(rc * rd.x - rs * rd.y, rs * rd.x + rc * rd.y)) - (rh - rr2); float dR = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - rr2;   // 뗏목은 네모, 선체는 끝이 둥근 캡슐 둘레
        { vec2 qx = abs(vec2(rc * rd.x - rs * rd.y, rs * rd.x + rc * rd.y)) - rh; if (rk > .5 && max(qx.x, qx.y) < -.1) discard; }   // never draw the sea through the deck: water on deck is the wash film's job
        float dC = 99., ring = 0.;
        for (int j = 0; j < 6; j++) { vec4 F = fl[j]; if (F.z <= 0.) continue; float d = length(X - F.xy) - F.z; dC = min(dC, d);
          for (int r = 0; r < 2; r++) { float ph = fract(t * .3 + F.w + float(r) * .5); float rw = .025 + ph * .035; ring = max(ring, (1. - smoothstep(rw * .3, rw, abs(d - .05 - ph * 1.5))) * (1. - ph) * smoothstep(.2, .5, n(X * 5. + F.w * 9.))); } }
        float dd = min(dR, dC);
        float lapN = n(X * 3.2 + vec2(t * .9, -t * .7)) * .6 + n(X * 7. - t * 1.3) * .4;
        float hug = (1. - smoothstep(.03 + .08 * lapN, .1 + .14 * lapN, dR)) * smoothstep(-.06, 0., dR) * smoothstep(.35, .6, n(X * 6. + t * 1.1));
        { float ph = fract(t * .27); float rw = .04 + ph * .04; ring = max(ring, (1. - smoothstep(rw * .3, rw, abs(dR - .1 - ph * 2.2))) * (1. - ph) * (1. - spd) * smoothstep(.3, .55, n(X * 4. + 3.))); }
        // sailing: bow wave, churned water astern, and the two V arms of the wake
        vec2 rl = vec2(dot(rd, vd), vd.x * rd.y - vd.y * rd.x); float wa = -rl.x - 1.4, ws = abs(rl.y);
        float kad = abs(ws - (1.5 + wa * .36)), kw = .14 + wa * .06, kfd = aa(0., wa) * (1. - smoothstep(2.5, 17., wa)), kn = n(X * 2.3 + vd * t * .5);
        float kfe = aa(.52, fract(wa * .62 + kad * 1.1 + kn * .5 - t * .35));
        float kel = kfd * ((1. - aa(kw * (.6 + .7 * kn), kad)) * kfe * aa(.3, n(vec2(wa * 1.3, ws * 2.) + 7.)) + .5 * (1. - aa(kw * .35, kad)) * aa(.45, kn));
        float churn = (1. - aa(.9 + wa * .06, ws)) * aa(-1.2, wa) * (1. - smoothstep(0., 12., wa)) * smoothstep(.6 + wa * .02, .72 + wa * .02, n(X * 4. + vd * t * 2.));
        float bow = (1. - smoothstep(.1 + .2 * lapN, .2 + .3 * lapN, dR)) * aa(1.1, rl.x) * aa(-.03, dR) * smoothstep(.3, .55, n(X * 5. + t * 2.));
        float wake = spd * max(kel * .7, max(churn * .6, bow * .85));
        // island shores: the same wobbly coastline as the beach mesh
        float dS = 99.;
        for (int j = 0; j < 4; j++) { vec4 I = isl[j]; if (I.z <= 0.) continue; vec2 d = X - I.xy; float a = atan(d.y, d.x); vec4 ph = isp[j];
          dS = min(dS, length(d) - I.z * (1. + .12 * sin(3. * a + ph.x) + .08 * sin(5. * a + ph.y) + .05 * sin(9. * a + ph.z))); }
        float dSn = dS + (n(X * 1.3 + t * .1) - .5) * 1.2;
        // surf lines rolling in toward the sand, and lacy foam that runs up and slides back with the swash
        float sPh = fract(t * .16 + n(X * .25) * .35), surf = (1. - smoothstep(.03, .1 + sPh * .1, abs(dS - (1. - sPh) * 3.6))) * sPh * smoothstep(.25, .55, n(X * 3. + t * .2)) * aa(0., dS);
        float swash = .22 + .18 * sin(t * .9 + n(X * .3) * 6.);
        float lace = n(X * 4. + vec2(t * .4, -t * .3)) * .6 + n(X * 9. - t * .6) * .4;
        float sFoam = (1. - smoothstep(swash * .4, swash + .2 + .3 * lapN, dS)) * (smoothstep(.4, .62, lace) * .75 + .25 * (1. - smoothstep(0., .2, dS))) * aa(-.4, dS);
        // —— swell: analytic height and slope of the same waves the vertices ride on ——
        vec3 nw = vec3(0., 1., 0.); float hN = 0., jn = 0., A = 0., sk = 0., sl = 0.;
        vec3 L = normalize(vec3(ldir.x, max(ldir.y, .12), ldir.z));
        if (sw > .01) {
          A = sw * ${SWA.toFixed(2)} * (.3 + .7 * smoothstep(-2., 18., dS)); float hh = 0., gx = 0., gz = 0., jac = 0.; vec2 X0 = vX;
          ${W_.map(w => `{ float ph = ${phG(w)}; float a = A * ${w.s.toFixed(3)} * ${envG(w)}${w.L < 9 ? ` * (1. - smoothstep(${(w.L * 12).toFixed(1)}, ${(w.L * 40).toFixed(1)}, dist))` : ''}; float s = sin(ph), c = cos(ph); hh += a * s; gx += a * ${w.k.toFixed(5)} * c * ${w.dx.toFixed(5)}; gz += a * ${w.k.toFixed(5)} * c * ${w.dz.toFixed(5)}; jac += a * ${w.k.toFixed(5)} * s; }`).join('\n          ')}
          nw = normalize(vec3(-gx, 1. - min(vQ * jac, .95), -gz)); hN = hh / (A * ${WSUM.toFixed(3)} + 1e-4);    // -1 trough … 1 crest (sets can go past)
          jn = jac / (A * ${(KS / .456).toFixed(3)} + 1e-4);
          sl = clamp((dot(nw, L) - L.y) / (A * .4 + .01), -1., 1.);   // relative slope: even a calm swell reads
          sk = (.55 + .45 * min(1., sw)) * (1. - smoothstep(110., 300., dist));
        }
        // —— wind ripples on top: a few short waves near the camera, finer ones only up close (no shimmer far away) ——
        float rA = amp * (.75 + .5 * w) * (1. + rain * .6);
        vec2 gD = rip(X, vec2(.97, .24), 2.6, .015, n(X * .35) * 3., dist, t)
                + rip(X, vec2(.6, .8), 1.45, .0093, n(X * .6 + 5.) * 3., dist, t)
                + rip(X, vec2(.99, -.14), .8, .0051, n(X * 1.1 + 9.) * 3., dist, t)
                + rip(X, vec2(.28, .96), .42, .0026, n(X * 2. + 3.) * 3., dist, t)
                + rip(X, vec2(-.5, .87), 1.9, .011, n(X * .5 + 21.) * 3., dist, t)
                + rip(X, vec2(.82, -.57), 1.1, .0068, n(X * .8 + 31.) * 3., dist, t)
                + rip(X, vec2(-.9, .44), .6, .0037, n(X * 1.4 + 47.) * 3., dist, t);
        { vec2 rp2 = X * vec2(1.1, 1.9); vec2 rn = vec2(n(rp2 + vec2(t * .35, t * .12) + 17.) - n(rp2 * 1.7 - vec2(t * .22, -t * .3) + 5.), n(rp2.yx * 1.3 + vec2(-t * .3, t * .2) + 9.) - n(rp2 * 2.3 + vec2(t * .18, t * .27) + 41.));
          gD += rn * .08 * (1. - smoothstep(30., 120., dist));
          vec2 rq = X * 4.7; gD += vec2(n(rq + vec2(t * .9, 0.)) - n(rq + vec2(.37, t * .7)), n(rq.yx + vec2(-t * .8, 3.)) - n(rq + vec2(t * .6, 7.3))) * .07 * (1. - smoothstep(4., 22., dist)); }   // fine chop right in front of the camera
        vec3 N2 = normalize(nw + vec3(-gD.x, 0., -gD.y) * rA);
        // —— the water itself: deep body seen through the surface, lighter where you look down into it, a glow through thin crests ——
        float nearK = 1. - smoothstep(8., 120., dist);
        float down = clamp(V.y, 0., 1.);
        vec3 body = mix(deep, shallow, .2 + .55 * nearK * (.35 + .65 * down));
        body = mix(body, mix(shallow, crest, .45), smoothstep(.62, .78, w) * amp * .16 * (1. - smoothstep(60., 220., dist)));   // the patchy field: brighter, choppier patches
        body *= 1. + sl * (sl > 0. ? .16 : .22) * sk;                                // face toward the light brighter, the back of the wave in shade
        body *= 1. + hN * .12 * sk;                                                  // troughs a shade deeper, crests lifted
        vec3 glowC = mix(shallow, crest, .55) * vec3(.8, 1.08, 1.02);                 // light passing through a thin crest turns green-blue
        vec3 Lh = normalize(vec3(-L.x, .25, -L.z));
        float sss = pow(max(dot(V, Lh), 0.), 3.) * smoothstep(-.2, .9, hN) * sk + smoothstep(.3, 1., hN) * .25 * sk;
        body += glowC * sss * (.35 + .4 * sunI) * (1. - gloom * .5);
        // shallows: the sand shows through, turquoise near the beach, fading into the deep a few metres out
        vec3 shoreC = mix(shallow, crest, .5) * vec3(.86, 1.1, 1.05);
        float sh1 = 1. - smoothstep(0., 7., dSn), sh2 = 1. - smoothstep(-.2, 2.2, dSn);
        body = mix(body, shoreC, sh1 * .55);
        body = mix(body, shoreC * 1.2 + vec3(.05, .04, .02) * bright * sunI, sh2 * .5);
        // shade of the raft and floating things on the water
        float ddw = min(dR, dC + .55) + (n(X * 2.2 + vec2(t * .3, 0.)) - .5) * .5;
        body *= 1. - .45 * exp(-max(dR, 0.) * 2.2) * aa(-.05, dR);
        body *= 1. - .25 * (1. - smoothstep(0., .8, ddw)) * aa(-.05, dd);
        // —— the sky in the water: Fresnel mirror (strong toward the horizon), sun on the facets, glitter ——
        float cv = max(dot(N2, V), 0.);
        float fres = .02 + .98 * pow(1. - cv, 5.);
        vec3 Rv = reflect(-V, N2); Rv.y = abs(Rv.y);
        vec3 skyC = mix(skyHor, skyMid, smoothstep(0., .3, Rv.y));
        vec3 col = mix(body, skyC, min(fres, mix(.8, .5, smoothstep(25., 160., dist))) * (1. - rain * .3));   // rough far water mirrors less than the glassy water up close
        vec3 Ls = normalize(ldir); float sd = max(dot(Rv, Ls), 0.) * step(-.04, Ls.y);
        float path = pow(sd, 90.) * .3 + pow(sd, 420.) * 1.3;                                   // the bright road on the water toward the low sun
        vec2 G = floor(X * 18.);
        float glit = smoothstep(.82, .97, h(G + floor(t * 4.))) * (1. - smoothstep(.12, .42, length(fract(X * 18.) - .5))) * pow(sd, 140.) * (1. - smoothstep(20., 90., dist));   // sparkles on the facets that catch it
        float sun = (path + glit * 2.) * sunI * (1. - rain * .8) * (1. - gloom * .6);
        // —— whitecaps: foam breaks on the steep front of the highest crests, frays at the rim and trails behind ——
        float foam = 0.; vec3 foamC = foamCol;
        float fLit = clamp(.78 + sl * .22, .5, 1.) * (.85 + .15 * max(dot(N2, L), 0.));
        if (sw > .01) {
          float th = max(.5, .7 - .12 * sw), fd = 1. - smoothstep(70., 220., dist);
          vec2 d0 = vec2(.969, .247), d1 = vec2(-d0.y, d0.x);
          float front = smoothstep(-.02, .12, dot(nw.xz, d0) / (A * .4 + .02) * .3);
          float crestK = smoothstep(th, th + .22, hN) * smoothstep(.1, .22, jn);
          vec2 Pf = X + d0 * t * 1.1;
          float fn = n(Pf * 4.5) * .55 + n(Pf * 11. + 7.) * .3 + n(Pf * 23. - 3.) * .15;
          float dens = crestK * (.45 + .55 * front) * .82;
          float core = smoothstep(1. - dens, 1. - dens + .06, fn) * smoothstep(.15, .25, dens) * aa(.02, dd);
          float edge = smoothstep(1. - dens * 1.25, 1. - dens * 1.25 + .05, fn) * smoothstep(.12, .2, dens) * (1. - core) * aa(.02, dd);
          vec2 Ps = vec2(dot(X, d1), dot(X, d0));
          float st = n(Ps * vec2(1.6, .22) + vec2(0., -t * .25)) * .7 + n(Ps * vec2(5., .8) + 31.) * .3;
          float trail = smoothstep(.72, .8, st) * smoothstep(th - .35, th - .05, hN) * (1. - smoothstep(th + .05, th + .2, hN)) * smoothstep(.08, .16, jn) * min(1., sw * .8) * aa(.02, dd);
          foam = max(max(trail * .35, edge * .6), core * .95) * fd;
        }
        col += sunCol * min(sun, 1.6) * .9 * (1. - foam);
        // foam on top of everything else (it scatters light instead of mirroring it)
        vec3 F1 = mix(glowC, foamC, .55) * fLit, F2 = foamC * fLit;
        col = mix(col, F1, max(ring * .55, hug * .75) * aa(-.02, dd));
        col = mix(col, mix(F1, F2, .4), wake * aa(-.02, dd));
        col = mix(col, F1, surf * .6);
        col = mix(col, F2, sFoam * .85);
        col = mix(col, F2, foam);
        // rain: rings opening on the water, a grey sheen
        if (rain > .01) {
          vec2 cg = X / .9, id = floor(cg); vec2 lcr = fract(cg) - .5 - (vec2(h(id + 3.1), h(id + 7.7)) - .5) * .5;
          float ph = fract(t * 1.4 + h(id) * 7.), rr = ph * .42; float ring2 = (1. - smoothstep(.015, .05, abs(length(lcr) - rr))) * (1. - ph) * step(h(id + 11.), rain * .9) * (1. - smoothstep(12., 45., dist));
          col = mix(col, mix(glowC, skyHor, .5), ring2 * .5);
          col = mix(col, vec3(dot(col, vec3(.3, .59, .11))), rain * .22);
        }
        // reflected lantern light: streaks stretched along "light → camera", broken up by the ripples
        vec3 add = vec3(0.);
        for (int i = 0; i < ${N}; i++) { if (float(i) >= nL) break;
          vec2 Lp = lp[i].xz, C = camPos.xz; vec2 dir = normalize(C - Lp); vec2 d = X - Lp; float along = dot(d, dir); float perp = abs(d.x * dir.y - d.y * dir.x + (n(X * vec2(2.6, 1.1) + vec2(t * .8, t * .3)) - .5) * (.6 + max(along, 0.) * .05));
          float wid = max(.35, .5 + lp[i].y * .06 + along * .018); float s = exp(-perp * perp / (wid * wid)) * smoothstep(-2., 1., along) * exp(-max(along, 0.) / (18. + lp[i].y * 1.5));
          float br = .55 + .45 * smoothstep(.35, .75, fract(w * 3. + along * 1.3 + n(X * 2. + t * .15) * 1.2 + t * .2));
          add += lc[i] * s * br;
          if (lp[i].y < 6.) { float r2 = dot(d, d); add += lc[i] * .2 * exp(-r2 / 7.); }
        }
        col += add * bright * .7 * (1. - foam * .5);
        float fog = 1. - exp(-fogDensity * fogDensity * vFog * vFog);
        col = mix(col, fogColor, fog);
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  // a fine grid near the middle (where the raft is) that widens toward the fogged edge, so the swell has vertices to move
  const geo = new THREE.PlaneGeometry(size, size, 320, 320), pa = geo.attributes.position, hs = size / 2, ga = .12;
  for (let i = 0; i < pa.count; i++) for (const c of [0, 1]) { const v = pa.getComponent(i, c) / hs; pa.setComponent(i, c, hs * v * (ga + (1 - ga) * Math.abs(v))); }
  geo.computeBoundingSphere(); geo.boundingSphere.radius += 4;
  const mesh = new THREE.Mesh(geo, m); mesh.rotation.x = -Math.PI / 2; mesh.receiveShadow = false; mesh.frustumCulled = false;
  // height of the swell at a world point (same formula as the shader, inverted for the sideways Gerstner shift)
  const shoreK = (x, z) => { let dS = 99; u.isl.value.forEach((I, j) => { if (I.z <= 0) return; const dx = x - I.x, dz = z - I.y, an = Math.atan2(dz, dx), ph = u.isp.value[j];
    dS = Math.min(dS, Math.hypot(dx, dz) - I.z * (1 + .12 * Math.sin(3 * an + ph.x) + .08 * Math.sin(5 * an + ph.y) + .05 * Math.sin(9 * an + ph.z))); }); const k = Math.min(1, Math.max(0, (dS + 2) / 20)); return .3 + .7 * k * k * (3 - 2 * k); };
  function disp(x, z, t, A) { let hx = 0, hz = 0, y = 0, S = 0; const dc = Math.hypot(x - mesh.position.x, z - mesh.position.z);
    for (const w of W_) { const lod = 1 - sm(w.L * 5, w.L * 10, dc); if (lod <= 0) continue; const al = w.dx * x + w.dz * z, ac = -w.dz * x + w.dx * z;
      const a = A * w.s * lod * (1 + w.gA * Math.sin(w.kg * al - w.wg * t + w.fg)) * (1 + w.lA * Math.sin(w.kl * ac - w.wl * t + w.fl)), ph = w.k * al - w.w * t + w.f, c = a * Math.cos(ph);
      y += a * Math.sin(ph); hx += c * w.dx; hz += c * w.dz; S += w.k * a; }
    const Q = Math.min(QG, QJ / Math.max(S, 1e-4)); return [hx * Q, y, hz * Q]; }
  const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  function heightAt(x, z, t) { const A = u.sw.value * SWA * shoreK(x, z); if (A <= 0) return 0; let x0 = x, z0 = z, d; for (let i = 0; i < 5; i++) { d = disp(x0, z0, t, A); x0 = x - d[0]; z0 = z - d[2]; } return d[1]; }
  return { mesh, u, heightAt, setLights(arr) { arr.slice(0, N).forEach((L, i) => { u.lp.value[i].copy(L.p); u.lc.value[i].set(L.c.r * L.i, L.c.g * L.i, L.c.b * L.i); }); u.nL.value = Math.min(N, arr.length); } };
}

// —— Particles: CPU computes positions deterministically from t → Points (square pixel dots, optional soft edge) ——
export function particles(n, fn, o = {}) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), a = new Float32Array(n), sz = new Float32Array(n), col = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1)); g.setAttribute('col', new THREE.BufferAttribute(col, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { scale: { value: o.scale ?? 1 }, soft: { value: o.soft ?? 0 } }, transparent: true, depthWrite: false, blending: o.blend ?? THREE.AdditiveBlending,
    vertexShader: `attribute float a, sz; attribute vec3 col; varying float vA; varying vec3 vC; uniform float scale; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = sz * scale * 400. / -mv.z; vA = a; vC = col; }`,
    fragmentShader: `varying float vA; varying vec3 vC; uniform float soft; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d) * 2.; float m = soft > .5 ? pow(max(0., 1. - r), 1.6) : step(max(abs(d.x), abs(d.y)), .5); gl_FragColor = vec4(vC * vA * m, soft > .5 ? m * vA : vA); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false;
  const tmp = { x: 0, y: 0, z: 0, a: 0, s: 1, r: 1, g: 1, b: 1 };
  p.userData.update = t => {
    for (let i = 0; i < n; i++) { tmp.a = 1; tmp.s = 1; fn(i, t, tmp); pos[i * 3] = tmp.x; pos[i * 3 + 1] = tmp.y; pos[i * 3 + 2] = tmp.z; a[i] = tmp.a; sz[i] = tmp.s; col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b; }
    g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = g.attributes.sz.needsUpdate = g.attributes.col.needsUpdate = true;
  };
  return p;
}

// —— Rain: line segments, slanted by the wind ——
export function rain(n, box, o = {}) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.LineBasicMaterial({ color: o.color ?? '#9fb4d0', transparent: true, opacity: o.opacity ?? .35, depthWrite: false, blending: THREE.AdditiveBlending });
  const L = new THREE.LineSegments(g, m); L.frustumCulled = false;
  const R = mulberry(o.seed ?? 9), seeds = [...Array(n)].map(() => [R(), R(), R(), .7 + R() * .6]);
  L.userData.update = (t, wind = [-6, 0]) => {
    const [x0, y0, z0, x1, y1, z1] = box, H = y1 - y0, sp = o.speed ?? 22, len = o.len ?? .9;
    for (let i = 0; i < n; i++) { const s = seeds[i], ph = ((s[1] * H - t * sp * s[3]) % H + H) % H, y = y0 + ph, dt = (H - ph) / (sp * s[3]);
      const x = x0 + ((s[0] * (x1 - x0) + wind[0] * dt) % (x1 - x0) + (x1 - x0)) % (x1 - x0), z = z0 + s[2] * (z1 - z0) + wind[1] * dt * 0;
      const vx = wind[0] / sp * len, vy = -len; pos.set([x, y, z, x - vx, y - vy, z], i * 6); }
    g.attributes.position.needsUpdate = true;
  };
  return L;
}

// —— Volumetric light shafts: additive cones/planes, fading along the length, soft edges, dust noise ——
export function shaft(len, r0, r1, col, o = {}) {
  const geo = new THREE.CylinderGeometry(r0, r1, len, 24, 1, true); geo.translate(0, -len / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Color(col) }, k: { value: o.k ?? .25 }, t: { value: 0 }, fall: { value: o.fall ?? 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform vec3 col; uniform float k, t, fall;
      void main(){ float e = abs(dot(normalize(vN), normalize(vV))); float edge = pow(e, 1.8); float along = pow(vUv.y, fall);
        float dust = .8 + .2 * sin(vUv.x * 40. + t * .7) * sin(vUv.y * 23. - t * .4);
        gl_FragColor = vec4(col * k * edge * along * dust, 1.); }`,
  });
  return new THREE.Mesh(geo, m);
}

// —— Light-shaft cards: along the axis, always turning the wide face toward the camera (axial billboard); fade out when facing the camera head-on, the halo takes over ——
export function beamCard(len, w0, w1, col, o = {}) {
  const geo = new THREE.BufferGeometry(), N = 16, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) { const u = i / N, w = w0 + (w1 - w0) * u; pos.push(u * len, -w / 2, 0, u * len, w / 2, 0); uv.push(u, 0, u, 1); if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { col: { value: new THREE.Color(col) }, k: { value: o.k ?? .5 }, t: { value: 0 }, fall: { value: o.fall ?? 1.2 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 col; uniform float k, t, fall;
      void main(){ float e = 1. - abs(vUv.y * 2. - 1.); e = e * e * (3. - 2. * e); float a = pow(max(1. - vUv.x, 0.001), fall) * smoothstep(0., .04, vUv.x);
        float dust = .85 + .15 * sin(vUv.x * 60. - t * 1.3) * sin(vUv.y * 9. + t * .5);
        gl_FragColor = vec4(col * max(k, 0.) * e * a * dust, 1.); }`,
  });
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false;
  const D = new THREE.Vector3(), V = new THREE.Vector3(), Nn = new THREE.Vector3(), B = new THREE.Vector3(), M4 = new THREE.Matrix4();
  // origin: world coordinates; dir: unit direction; returns the side factor (1 = seen from the side, 0 = head-on)
  mesh.userData.aim = (origin, dir, cam) => {
    D.copy(dir).normalize(); V.copy(cam.position).sub(origin); const vl = V.length(); V.divideScalar(vl);
    Nn.copy(V).addScaledVector(D, -V.dot(D)); if (Nn.lengthSq() < 1e-8) Nn.set(0, 1, 0); Nn.normalize(); B.crossVectors(Nn, D).normalize();
    M4.makeBasis(D, B, Nn); mesh.quaternion.setFromRotationMatrix(M4); mesh.position.copy(origin);
    return Math.sqrt(Math.max(0, 1 - Math.pow(V.dot(D), 2)));
  };
  return mesh;
}
