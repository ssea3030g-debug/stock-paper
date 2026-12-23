// 바다: 사인파 묶음 4단(길이 41, 11.3, 3.1, 0.83m)을 매 프레임 타일에 그려 변위와 기울기로 쓴다. 긴 두 단은 CPU에서도 계산해 뗏목을 띄운다.
import * as THREE from 'three';
const G = 9.81, NW = 48;
export const CASC = [
  { L: 41, rot: 0, lo: 1.4, hi: 5.6, slope: .0095 },
  { L: 11.3, rot: .62, lo: 1.5, hi: 5.6, slope: .0210 },
  { L: 3.1, rot: -.47, lo: 1.5, hi: 5.6, slope: .0160 },
  { L: .83, rot: 1.13, lo: 1.5, hi: 21, slope: .0190, p: .9 },
];
// 타일에 넣지 않는 긴 너울 셋: 41m마다 같은 무늬가 되풀이되는 것을 깨고 바다 전체가 천천히 오르내리게 한다. [파장, 높이, 바람과의 각]
export const CHOP = .95, WIND = Math.atan2(-.64, .76);
export const SWELL = [[58, .085, .38], [87, .115, -.30], [131, .13, .12]].map(([L, a, r], i) => { const k = 2 * Math.PI / L, d = WIND + r; return { x: Math.cos(d) * k, z: Math.sin(d) * k, k, a, om: Math.sqrt(G * k), ph: i * 2.1 }; });
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
CASC.forEach((c, ci) => {
  const r = rng(77 + ci * 13), K = 2 * Math.PI / c.L, cand = [];
  for (let n = -Math.ceil(c.hi); n <= c.hi; n++) for (let m = -Math.ceil(c.hi); m <= c.hi; m++) {
    const q = Math.hypot(n, m); if (q < c.lo || q > c.hi) continue;
    // 타일은 rot만큼 돌아가 있으므로 바람 방향도 그만큼 되돌려 비교한다
    const d = Math.cos(Math.atan2(m, n) - (WIND - c.rot)); if (d < -.75) continue;
    const spread = .55 + .45 * d, k = q * K, long = Math.exp(-Math.pow(.36 / k, 2));
    cand.push({ n, m, k, w: spread * long / q ** (c.p || 2) });            // 옥타브마다 기울기 분산이 고르게
  }
  // 무게에 비례해 뽑는다
  c.waves = []; let tot = cand.reduce((s, x) => s + x.w, 0);
  while (c.waves.length < NW && cand.length) {
    let t = r() * tot, i = 0; while (i < cand.length - 1 && (t -= cand[i].w) > 0) i++;
    const x = cand.splice(i, 1)[0]; tot -= x.w; c.waves.push({ kx: x.n * K, kz: x.m * K, n: x.n, m: x.m, k: x.k, om: Math.sqrt(G * x.k + 7.4e-5 * x.k ** 3), ph: r() * 6.2832, e: x.w * (.4 + 1.2 * r()) });
  }
  const se = c.waves.reduce((s, x) => s + x.e, 0); c.waves.forEach(x => x.a = Math.sqrt(2 * c.slope * x.e / se) / x.k);
  while (c.waves.length < NW) c.waves.push({ kx: K, kz: 0, n: 1, m: 0, k: K, om: 0, ph: 0, a: 0 });
  c.c = Math.cos(c.rot); c.s = Math.sin(c.rot);
});
// 배와 떠 있는 것이 탈 물 높이 (긴 두 단만). k0, k1: 단마다의 세기. 옆으로 밀린 만큼 되짚어 찾는다
function disp(x, z, t, k0, k1, o) {
  let h = 0, dx = 0, dz = 0;
  for (let i = 0; i < 2; i++) { const c = CASC[i], K = i ? k1 : k0, X = c.c * x + c.s * z, Z = -c.s * x + c.c * z; let lx = 0, lz = 0; for (const w of c.waves) { if (!w.a) continue; const th = w.kx * X + w.kz * Z - w.om * t + w.ph, a = w.a * K; h += a * Math.cos(th); const s = Math.sin(th) * a * CHOP / w.k; lx -= w.kx * s; lz -= w.kz * s; } dx += c.c * lx - c.s * lz; dz += c.s * lx + c.c * lz; }
  for (const w of SWELL) h += w.a * k0 * Math.cos(w.x * x + w.z * z - (w.om * t) % (2 * Math.PI) + w.ph);
  o[0] = dx; o[1] = dz; return h;
}
const _d = [0, 0];
export function height(x, z, t, k0 = 1, k1 = 1) { let px = x, pz = z, h = 0; for (let i = 0; i < 3; i++) { h = disp(px, pz, t, k0, k1, _d); px = x - _d[0]; pz = z - _d[1]; } return h; }
export class Waves {
  constructor(renderer, N) {
    this.r = renderer; this.rt = [];
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { W: { value: [] }, A: { value: [] }, L: { value: 1 } },
      vertexShader: 'out vec2 q; void main(){ q=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `precision highp float; in vec2 q; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform vec4 W[${NW}]; uniform vec2 A[${NW}];
      void main(){ vec3 D=vec3(0.); vec2 s=vec2(0.); float dv=0.;
        for(int i=0;i<${NW};i++){ vec4 w=W[i]; float a=A[i].x, k=A[i].y, th=6.2831853*dot(w.xy,q)+w.z, S=sin(th), C=cos(th); vec2 h=normalize(w.xy);
          D+=vec3(-h.x*S*${CHOP},C,-h.y*S*${CHOP})*a; s-=h*k*a*S; dv-=k*a*C*${CHOP}; }
        float J=max(1.+dv,.4); s/=J; o0=vec4(D,1.); o1=vec4(s,J,dot(s,s)); }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    CASC.forEach((c, i) => {
      const n = i === 3 ? N * 2 : N, rt = new THREE.WebGLRenderTarget(n, n, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      rt.textures[1].anisotropy = 4; this.rt.push(rt); c.W = c.waves.map(w => new THREE.Vector4(w.n, w.m, 0, 0)); c.A = c.waves.map(w => new THREE.Vector2(w.a, w.k)); c.N = n;
    });
  }
  update(t) {
    CASC.forEach((c, i) => { c.waves.forEach((w, j) => { c.W[j].z = (w.ph - w.om * t) % 6.283185307; }); this.mat.uniforms.W.value = c.W; this.mat.uniforms.A.value = c.A; this.r.setRenderTarget(this.rt[i]); this.r.render(this.scene, this.cam); });
  }
}
