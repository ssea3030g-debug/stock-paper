// Atmosphere pieces: sky, stars, sea surface, particles (fireflies/dust/sparks/rain), volumetric light shafts, firelight flicker
import * as THREE from 'three';
import { h2, mulberry } from './px.js';

export const flick = (t, s = 0) => 1 + .09 * Math.sin(t * 13.1 + s) + .06 * Math.sin(t * 23.7 + s * 2.1) + .05 * Math.sin(t * 7.3 + s * 3.3);

// —— Sky dome (gradient + moon halo), not affected by fog ——
export function sky(o = {}) {
  const u = {
    top: { value: new THREE.Color(o.top ?? '#070b1c') }, mid: { value: new THREE.Color(o.mid ?? '#16254a') }, hor: { value: new THREE.Color(o.hor ?? '#3a5270') },
    moonDir: { value: (o.moonDir ?? new THREE.Vector3(-.3, .35, -1)).clone().normalize() }, moonCol: { value: new THREE.Color(o.moonCol ?? '#dfe8ff') }, moonI: { value: o.moonI ?? 1 },
    k: { value: 1 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize((modelMatrix * vec4(position,0.)).xyz); vec4 p = projectionMatrix * viewMatrix * vec4((modelMatrix*vec4(position,1.)).xyz,1.); gl_Position = p.xyww; }`,
    fragmentShader: `varying vec3 vD; uniform vec3 top, mid, hor, moonCol; uniform vec3 moonDir; uniform float moonI, k;
      void main(){ float y = vD.y; vec3 c = y > .18 ? mix(mid, top, smoothstep(.18, .75, y)) : mix(hor, mid, smoothstep(-.02, .18, y));
        float d = max(dot(normalize(vD), moonDir), 0.); c += moonCol * (pow(d, 900.) * 6. + pow(d, 60.) * .25 + pow(d, 8.) * .06) * moonI;
        gl_FragColor = vec4(c * k, 1.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m); mesh.renderOrder = -10; mesh.frustumCulled = false;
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
export const WAVES = [[.32, 38, .30, 0], [.18, 24, .40, 1.7], [-.42, 15, .26, 4.1], [.95, 9.5, .15, 2.3], [-1.15, 6.2, .09, 5.2]];
const WSUM = WAVES.reduce((a, w) => a + w[2], 0), SWQ = .85, SWA = .5;   // SWA: metres of height per unit of swell
const W_ = WAVES.map(([a, L, s, f]) => { const k = 6.2832 / L; return { dx: Math.cos(a), dz: Math.sin(a), k, w: Math.sqrt(9.8 * k), s, f }; });
// —— Sea surface: pixelated ripples + streaks of reflected light + glints of moonlight ——
export function sea(size = 600, o = {}) {
  const N = 8;
  const u = {
    t: { value: 0 }, ppm: { value: o.ppm ?? 10 }, deep: { value: new THREE.Color(o.deep ?? '#050c18') }, shallow: { value: new THREE.Color(o.shallow ?? '#112640') },
    crest: { value: new THREE.Color(o.crest ?? '#3a6286') }, camPos: { value: new THREE.Vector3() },
    lp: { value: [...Array(N)].map(() => new THREE.Vector3()) }, lc: { value: [...Array(N)].map(() => new THREE.Vector3()) }, nL: { value: 0 },
    fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, calm: { value: 0 }, bright: { value: 1 },
    rp: { value: new THREE.Vector3(0, 0, 0) }, ra: { value: 0 }, rh: { value: new THREE.Vector2(0, 0) }, rk: { value: 1 }, fl: { value: [...Array(6)].map(() => new THREE.Vector4(0, 0, 0, 0)) }, isl: { value: [...Array(4)].map(() => new THREE.Vector4(0, 0, 0, 0)) }, isp: { value: [...Array(4)].map(() => new THREE.Vector4(0, 0, 0, 0)) }, vd: { value: new THREE.Vector2(0, 1) }, spd: { value: 0 }, sw: { value: .6 }, ldir: { value: new THREE.Vector3(.4, .7, .3) }, foamCol: { value: new THREE.Color(o.foam ?? '#d8d0f4') },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec3 vW; varying float vFog; uniform float t, sw; uniform vec4 isl[4]; uniform vec4 isp[4];
      void main(){ vec4 w = modelMatrix * vec4(position,1.);
        // swell lifts the whole surface; damped in the shallows around islands, short waves fade where the mesh gets coarse
        float dS = 99.; for (int j = 0; j < 4; j++) { vec4 I = isl[j]; if (I.z <= 0.) continue; vec2 d = w.xz - I.xy; float an = atan(d.y, d.x); vec4 ph = isp[j];
          dS = min(dS, length(d) - I.z * (1. + .12 * sin(3. * an + ph.x) + .08 * sin(5. * an + ph.y) + .05 * sin(9. * an + ph.z))); }
        float A = sw * ${SWA.toFixed(2)} * (.3 + .7 * smoothstep(-2., 18., dS)); float dc = length(w.xz - (modelMatrix * vec4(0.,0.,0.,1.)).xz); vec3 D = vec3(0.); vec2 X = w.xz;
        ${W_.map(w => `{ float lod = 1. - smoothstep(${(6.2832 / w.k * 5).toFixed(1)}, ${(6.2832 / w.k * 10).toFixed(1)}, dc); float ph = ${w.k.toFixed(5)} * dot(vec2(${w.dx.toFixed(5)}, ${w.dz.toFixed(5)}), X) - ${w.w.toFixed(5)} * t + ${w.f.toFixed(3)}; float a = A * ${w.s.toFixed(3)} * lod; D.y += a * sin(ph); D.xz += ${(SWQ / (w.k * WSUM * SWA * 1.6)).toFixed(4)} * a * ${w.k.toFixed(5)} * vec2(${w.dx.toFixed(5)}, ${w.dz.toFixed(5)}) * cos(ph); }`).join('\n        ')}
        D.xz *= min(1., 1.6 / max(sw, .01)); w.xyz += D; vW = w.xyz; vec4 mv = viewMatrix * w; vFog = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying vec3 vW; varying float vFog; uniform float t, ppm, nL, fogDensity, calm, bright, ra, spd, rk, sw; uniform vec3 ldir; uniform vec3 deep, shallow, crest, camPos, fogColor, rp, foamCol; uniform vec2 rh, vd; uniform vec4 fl[6]; uniform vec4 isl[4]; uniform vec4 isp[4]; uniform vec3 lp[${N}]; uniform vec3 lc[${N}];
      float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }   // sin-free hash: phone GPUs lose precision in sin() of big numbers and the noise breaks into squares
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float bayer(vec2 p){ vec2 q = mod(floor(p), 4.); int x = int(q.x), y = int(q.y); int i = y*4+x; float B[16]; B[0]=0.;B[1]=8.;B[2]=2.;B[3]=10.;B[4]=12.;B[5]=4.;B[6]=14.;B[7]=6.;B[8]=3.;B[9]=11.;B[10]=1.;B[11]=9.;B[12]=15.;B[13]=7.;B[14]=13.;B[15]=5.; for(int k=0;k<16;k++) if(k==i) return (B[k]+.5)/16.; return .5; }
      void main(){
        // pixel grid that stays about the same size on screen: finer near the camera (nested x2 / x4 grids, so no seams)
        float d0 = length(vW - camPos);
        float pm = ppm * (d0 < 14. ? 4. : d0 < 40. ? 2. : 1.);
        vec2 P = floor(vW.xz * pm) / pm;
        vec2 G = floor(vW.xz * pm);
        float amp = 1. - calm * .7;
        float tc = t * .55; float w1 = n(P * vec2(.35, 1.4) + vec2(tc * .25, tc * .06)), w2 = n(P * vec2(.8, 2.6) - vec2(tc * .18, -tc * .1) + 13.);
        float wF = w1 * .6 + w2 * .4;
        // near the camera the same sea, but with smaller ripples (finer field blended in, so the pattern reads like the far water)
        float n1 = n(P * vec2(.35, 1.4) * 1.8 + vec2(tc * .4, tc * .1) + 41.), n2 = n(P * vec2(.8, 2.6) * 1.8 - vec2(tc * .28, -tc * .16) + 77.);
        float w = mix(n1 * .6 + n2 * .4, wF, smoothstep(10., 34., d0));
        float dist = length(vW - camPos);
        vec3 col = mix(shallow, deep, smoothstep(10., 120., dist));
        float band = smoothstep(.62, .7, w) * amp; col = mix(col, crest, band * .55 * (1. - smoothstep(60., 220., dist)));
        // —— contact with floating things: shadowed water + a lapping foam rim (pixel-quantised like the rest) ——
        vec2 rd = P - rp.xz; float rc = cos(ra), rs = sin(ra); float rr2 = rk > .5 ? 0. : rh.x * .92; vec2 q = abs(vec2(rc * rd.x - rs * rd.y, rs * rd.x + rc * rd.y)) - (rh - rr2); float dR = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - rr2;   // 뗏목은 네모, 선체는 끝이 둥근 캡슐 둘레
        { vec2 rx = vW.xz - rp.xz; vec2 qx = abs(vec2(rc * rx.x - rs * rx.y, rs * rx.x + rc * rx.y)) - rh; if (rk > .5 && max(qx.x, qx.y) < -.1) discard; }   // never draw the sea through the deck: water on deck is the wash film's job
        // floating debris: a shaded contact patch and thin ripple rings that spread and fade (no white blotches)
        float dC = 99., ring = 0.;
        for (int j = 0; j < 6; j++) { vec4 F = fl[j]; if (F.z <= 0.) continue; float d = length(P - F.xy) - F.z; dC = min(dC, d);
          for (int r = 0; r < 2; r++) { float ph = fract(t * .3 + F.w + float(r) * .5); ring = max(ring, step(abs(d - .05 - ph * 1.5), .03 + ph * .03) * (1. - ph) * step(.3, n(P * 5. + F.w * 9.))); } }
        float dd = min(dR, dC);
        col *= 1. - .45 * exp(-max(dR, 0.) * 2.2) * step(-.05, dR);
        float lapN = n(P * 3.2 + vec2(t * .9, -t * .7)) * .6 + n(P * 7. - t * 1.3) * .4;
        // raft: water lapping the logs (thin, broken, wave-coloured) and a slow ring pushed out on each bob
        float hug = step(dR, .06 + .1 * lapN) * step(-.03, dR) * step(.5, n(P * 6. + t * 1.1));
        { float ph = fract(t * .27); ring = max(ring, step(abs(dR - .1 - ph * 2.2), .04 + ph * .03) * (1. - ph) * (1. - spd) * step(.4, n(P * 4. + 3.))); }
        // sailing: bow wave, churned water astern, and the two V arms of the wake
        vec2 rl = vec2(dot(rd, vd), vd.x * rd.y - vd.y * rd.x); float wa = -rl.x - 1.4, ws = abs(rl.y);
        float kel = step(abs(ws - (1.5 + wa * .36)), .06 + wa * .012) * step(0., wa) * (1. - smoothstep(4., 36., wa)) * step(.32, n(P * 3. + vec2(t * .6, 0.)));
        float churn = step(ws, .9 + wa * .06) * step(-1.2, wa) * (1. - smoothstep(0., 12., wa)) * step(.66 + wa * .02, n(P * 4. + vd * t * 2.));
        float bow = step(dR, .16 + .28 * lapN) * step(1.1, rl.x) * step(-.03, dR) * step(.4, n(P * 5. + t * 2.));
        float wake = spd * max(kel * .7, max(churn * .55, bow * .8));
        // island shores: the same wobbly coastline as the beach mesh → shallows, surf lines rolling in, foam at the sand
        float dS = 99.;
        for (int j = 0; j < 4; j++) { vec4 I = isl[j]; if (I.z <= 0.) continue; vec2 d = P - I.xy; float a = atan(d.y, d.x); vec4 ph = isp[j];
          dS = min(dS, length(d) - I.z * (1. + .12 * sin(3. * a + ph.x) + .08 * sin(5. * a + ph.y) + .05 * sin(9. * a + ph.z))); }
        float sPh = fract(t * .16 + n(P * .25) * .35), surf = step(abs(dS - (1. - sPh) * 3.4), .07 + sPh * .05) * sPh * step(.35, n(P * 3. + t * .2)) * step(0., dS);
        float sFoam = step(dS, .18 + .3 * lapN) * step(.4, n(P * 5. + t * .8)) * step(-.4, dS);
        // reflected light: vertical streaks stretched along the "light → camera" direction, broken up by the ripples
        vec3 add = vec3(0.);
        for (int i = 0; i < ${N}; i++) { if (float(i) >= nL) break;
          vec2 L = lp[i].xz, C = camPos.xz; vec2 dir = normalize(C - L); vec2 d = vW.xz - L; float along = dot(d, dir); float perp = abs(d.x * dir.y - d.y * dir.x + (n(P * vec2(2.6, 1.1) + vec2(t * .8, t * .3)) - .5) * (.6 + max(along, 0.) * .05));
          float wid = max(.35, .5 + lp[i].y * .06 + along * .018); float s = exp(-perp * perp / (wid * wid)) * smoothstep(-2., 1., along) * exp(-max(along, 0.) / (18. + lp[i].y * 1.5));
          vec2 GW = floor(vW.xz * ppm); float br = step(.55, fract(w * 3. + GW.y * .15 + n(P * 2. + t * .15) * 1.2 + t * .2));
          add += lc[i] * s * (.5 + .5 * br);
          if (lp[i].y < 6.) { float r2 = dot(vW.xz - L, vW.xz - L); add += lc[i] * .22 * exp(-r2 / 7.) * (.7 + .3 * step(.5, fract(w * 4. + G.x * .07))); }
        }
        // glint sparkles
        float sp = step(.997, h(G + floor(t * 1.5))) * step(.6, w) * amp * (1. - smoothstep(10., 40., dist)) * .5;
        // Clean pixel-art water: flat colour bands from the wave field (no dither), thin broken crest lines,
        // a shadow step around the raft, a patchy foam rim, the warm light in 3 flat steps.
        vec3 R0 = deep * .85, R1 = mix(deep, shallow, .5), R2 = shallow, R3 = mix(shallow, crest, .28), R4 = mix(shallow, crest, .6);
        float far = smoothstep(25., 110., dist);
        int k = w < .4 ? 1 : w < .7 ? 2 : 3;
        if (far > .5 && k == 3) k = 2;
        float shw = dS + (n(P * 1.3 + t * .1) - .5) * 1.2;
        if (shw < 1.6) k += 1;                     // shallows step lighter toward the beach
        k = k > 3 ? 3 : k;
        float ddw = min(dR, dC + .55) + (n(P * 2.2 + vec2(t * .3, 0.)) - .5) * .5;              // wobbly edge, so the shade follows the ripples
        if (ddw < .8 && dd > -.05) k -= 1;                                     // the raft's shade on the water
        if (ddw < .3 && dd > -.05) k -= 1;
        k = k < 0 ? 0 : k;
        vec3 qc = k == 0 ? R0 : k == 1 ? R1 : k == 2 ? R2 : R3;
        float cl = step(abs(w - .72), .009) * step(.6, n(G * .18 + vec2(t * .25, 0.))) * (1. - far);   // crest lines
        qc = mix(qc, R4, cl * .55);
        qc = mix(qc, R4, max(ring * .7, hug * .8) * step(-.02, dd));
        qc = mix(qc, mix(R4, foamCol, .3), wake * step(-.02, dd));
        qc = mix(qc, vec3(.17, .3, .4), .2 * (1. - smoothstep(0., 4., dS)));   // a hint of teal in the shallows
        qc = mix(qc, R4, surf * .75); qc = mix(qc, mix(R4, foamCol, .45), sFoam * .85);
        // —— swell: the same waves as the vertex lift, evaluated on the pixel grid so the light and foam stay crisp ——
        if (sw > .01) {
          float A = sw * ${SWA.toFixed(2)} * (.3 + .7 * smoothstep(-2., 18., dS)); float hh = 0., gx = 0., gz = 0., jac = 0.;
          ${W_.map(w => `{ float ph = ${w.k.toFixed(5)} * dot(vec2(${w.dx.toFixed(5)}, ${w.dz.toFixed(5)}), P) - ${w.w.toFixed(5)} * t + ${w.f.toFixed(3)}; float a = A * ${w.s.toFixed(3)}; float s = sin(ph), c = cos(ph); hh += a * s; gx += a * ${w.k.toFixed(5)} * c * ${w.dx.toFixed(5)}; gz += a * ${w.k.toFixed(5)} * c * ${w.dz.toFixed(5)}; jac += a * ${w.k.toFixed(5)} * s; }`).join('\n          ')}
          vec3 nw = normalize(vec3(-gx, 1., -gz)); float hN = hh / (A * ${WSUM.toFixed(3)} + 1e-4);    // -1 trough … 1 crest
          vec3 L = normalize(vec3(ldir.x, max(ldir.y, .25), ldir.z)); float sl = (dot(nw, L) - dot(vec3(0., 1., 0.), L)) / (A * .4 + .01);   // relative slope: even a calm swell reads
          sl = floor(clamp(sl, -1., 1.) * 3. + .5) / 3.;                                // 3 flat steps each way, like the rest of the water
          float sk = (.55 + .45 * min(1., sw)) * (1. - smoothstep(90., 260., dist));
          qc *= 1. + sl * (sl > 0. ? .2 : .26) * sk;                                                      // face toward the light brighter, back of the wave in shade
          qc *= 1. + (floor(hN * 2. + .5) / 2.) * .14 * sk;                               // troughs a shade deeper, crests lifted
          vec3 V = normalize(camPos - vW); float fr = pow(1. - max(dot(nw, V), 0.), 5.);
          qc = mix(qc, R3, step(.5, fr) * .25 * sk * (1. - far));                                    // grazing faces catch the sky
          // whitecaps: foam breaks on the steep front of the highest crests as a frayed, pixel-broken patch (never a solid sheet),
          // thins out over the crest and leaves faint streaks trailing behind along the direction the waves travel
          float th = max(.5, .7 - .12 * sw), jn = jac / (A + 1e-4), fd = 1. - smoothstep(60., 200., dist);
          vec2 d0 = vec2(.969, .247), d1 = vec2(-d0.y, d0.x);
          float front = smoothstep(-.02, .12, dot(nw.xz, d0) / (A * .4 + .02) * .3);             // forward-leaning face of the wave
          float crestK = smoothstep(th, th + .22, hN) * smoothstep(.1, .22, jn);
          vec2 Pf = P + d0 * t * 1.1;                                                              // foam rides forward with the crest
          float fn = n(Pf * 4.5) * .55 + n(Pf * 11. + 7.) * .3 + n(Pf * 23. - 3.) * .15;           // clumpy foam texture
          float dens = crestK * (.45 + .55 * front) * .82;
          float core = step(1. - dens, fn) * step(.2, dens) * step(.02, dd);
          float edge = step(1. - dens * 1.25, fn) * step(.16, dens) * (1. - core) * step(.02, dd);                   // frayed rim around each clump
          vec2 Ps = vec2(dot(P, d1), dot(P, d0));
          float st = n(Ps * vec2(1.6, .22) + vec2(0., -t * .25)) * .7 + n(Ps * vec2(5., .8) + 31.) * .3; // streaks stretched along the travel direction
          float trail = step(.74, st) * smoothstep(th - .35, th - .05, hN) * (1. - smoothstep(th + .05, th + .2, hN)) * step(.12, jn) * min(1., sw * .8) * step(.02, dd);
          float fl = clamp(.75 + sl * .25, .45, 1.);                                               // foam in the wave's shade is dimmer
          qc = mix(qc, mix(R3, foamCol, .3) * fl, trail * .45 * fd);
          qc = mix(qc, mix(R4, foamCol, .4) * fl, edge * .6 * fd);
          qc = mix(qc, mix(R4, foamCol, .8) * fl, core * .92 * fd);
        }
        float aw = length(add * bright); vec3 ah = aw > 0. ? add * bright / aw : vec3(0.);
        float aq = floor(aw * 3. + .35) / 3. * .75;
        col = qc + ah * aq + crest * sp * 1.4 * bright;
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
  function disp(x, z, t, A) { let dx = 0, dy = 0, dz = 0; for (const w of W_) { const ph = w.k * (w.dx * x + w.dz * z) - w.w * t + w.f, a = A * w.s, q = SWQ / (w.k * WSUM * SWA * 1.6); dy += a * Math.sin(ph); const c = q * a * w.k * Math.cos(ph); dx += c * w.dx; dz += c * w.dz; } const fk = Math.min(1, 1.6 * SWA / Math.max(A, 1e-3)); return [dx * fk, dy, dz * fk]; }
  function heightAt(x, z, t) { const A = u.sw.value * SWA * shoreK(x, z); if (A <= 0) return 0; let x0 = x, z0 = z, d; for (let i = 0; i < 3; i++) { d = disp(x0, z0, t, A); x0 = x - d[0]; z0 = z - d[2]; } return d[1]; }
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
