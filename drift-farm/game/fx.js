// Atmosphere pieces: stars, particles (fireflies/dust/sparks/rain), volumetric light shafts, firelight flicker
import * as THREE from 'three';
import { h2, mulberry } from './px.js';

export const flick = (t, s = 0) => 1 + .09 * Math.sin(t * 13.1 + s) + .06 * Math.sin(t * 23.7 + s * 2.1) + .05 * Math.sin(t * 7.3 + s * 3.3);

// —— Stars: soft points, twinkling ——
export function stars(n = 600, seed = 3, o = {}) {
  const R = mulberry(seed), pos = [], ph = [];
  for (let i = 0; i < n; i++) { const a = R() * Math.PI * 2, y = .08 + Math.pow(R(), .8) * .9, r = Math.sqrt(1 - y * y); pos.push(Math.cos(a) * r * 800, y * 800, Math.sin(a) * r * 800); ph.push(R() * 10, .4 + R() * R() * 1.6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 2));
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, k: { value: 1 }, px: { value: o.px ?? 3 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec2 ph; uniform float t, px; varying float vA; void main(){ vec4 p = projectionMatrix * viewMatrix * vec4(position,1.); gl_Position = p.xyww; vA = ph.y * (.65 + .35 * sin(t * (1.5 + ph.x * .3) + ph.x * 7.)); gl_PointSize = px * (ph.y > 1.3 ? 2. : 1.); }`,
    fragmentShader: `varying float vA; uniform float k; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.8,.87,1.) * vA * k * exp(-r * r * 3.5) * step(r, 1.), 1.); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = -9; return p;
}

// —— Particles: CPU computes positions deterministically from t → Points (round dots; soft 1 = wide halo, soft 2 = crisp round flake) ——
export function particles(n, fn, o = {}) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), a = new Float32Array(n), sz = new Float32Array(n), col = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1)); g.setAttribute('col', new THREE.BufferAttribute(col, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { scale: { value: o.scale ?? 1 }, soft: { value: o.soft ?? 0 }, pm: { value: o.blend === THREE.NormalBlending ? 0 : 1 } }, transparent: true, depthWrite: false, blending: o.blend ?? THREE.AdditiveBlending,
    vertexShader: `attribute float a, sz; attribute vec3 col; varying float vA, vS; varying vec3 vC; uniform float scale; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = sz * scale * 400. / -mv.z; vA = a; vC = col; vS = float(gl_VertexID) * 3.7; }`,
    fragmentShader: `varying float vA, vS; float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
       varying vec3 vC; uniform float soft, pm; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d) * 2.; float m = soft > 1.5 ? smoothstep(1., .55, r) : soft > .5 ? pow(max(0., 1. - r), 1.6) : smoothstep(1., .35, r); if (pm < .5 && soft > .5 && soft < 1.5) { vec2 q = gl_PointCoord * 3. + vS; float w = n(q) * .55 + n(q * 2.3) * .3 + n(q * 5.1) * .15; m = smoothstep(.15, .75, m * 1.5 * (.35 + w)); }   // 물안개·연기: 뭉게뭉게 찢긴 가장자리
      if (m <= 0.) discard; gl_FragColor = vec4(vC * mix(1., vA * m, pm), m * vA); }`,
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
