// 하늘: 사진 HDR 하늘(시각·날씨별)을 섞어 그린다. 같은 하늘로 환경맵(간접광·물 반사)도 만든다.
// 단위: 하늘의 평균 밝기(조도/π)가 .35 × 층의 세기. 노출은 post.js에서 한 번만 건다.
import * as THREE from 'three';
import { GLSL_LK, uLk } from './look.js';

// horS/horA: 해 쪽·반대쪽 수평선 색 (tools/skies.py가 출력한 값)
export const SKIES = {
  dawn: { horS: [1.092, .635, .355], horA: [.283, .298, .322] }, noon: { horS: [.539, .598, .717], horA: [.212, .22, .273] }, noon2: { horS: [.47, .528, .563], horA: [.206, .219, .235] },
  dusk: { horS: [3.4, 2.0, 1.0], horA: [.172, .146, .167], du: .24 }, night: { horS: [.62, .80, 1.05], horA: [.30, .42, .62], low: 1 }, grey: { horS: [.221, .223, .237], horA: [.176, .175, .187] }, storm: { horS: [.228, .194, .162], horA: [.164, .159, .154] },
};
const base = new URL('./tex/', import.meta.url).href;

// 수평선 가까이는 흐리게 뭉갠 하늘을 쓴다(하늘과 먼 바다가 이음매 없이 만난다). uHaze: 안개가 하늘을 덮는 정도
export const GLSL_HOR = `
uniform float uHaze,uHazeK;
vec3 horizon(samplerCube e, vec3 d){ return textureLod(e,normalize(vec3(d.x,length(d.xz)*.055,d.z)),3.).rgb; }
vec3 hazeC(vec3 d){ float s=pow(clamp(dot(normalize(d),uLk[1].xyz)*.5+.5,0.,1.),5.); return mix(uLk[3].rgb,uLk[2].rgb,s); }
`;
export const GLSL_SKY = `
uniform sampler2D uS0,uS1,uS2,uS3; uniform vec4 uSK[4]; uniform float uSA[4], uSD[4]; uniform vec3 uSunD, uSunC; uniform float uMoon;
vec3 sky1(sampler2D s, vec3 d, vec4 k, float az, float low){ d.y=d.y<.03?.018+max(d.y,0.)*.4:d.y; float u=.5+(atan(d.z,d.x)-az)/6.2831853, v=(.5-asin(clamp(d.y,-.09,1.))/3.14159265)*2048./1088.; vec3 c=pow(textureLod(s,vec2(fract(u),v),0.).rgb,vec3(2.2)); c=1.5*c/max(1.-c,.012);
  // 밤하늘 수평선의 불빛은 지운다
  if(low>.5){ float h=1.-smoothstep(.0,.30,d.y); c*=mix(vec3(1.),vec3(.20,.26,.36),h); }
  return c*k.rgb*k.a; }
vec3 skyRad(vec3 d){ vec3 c=vec3(0.); if(uSK[0].a>.001)c+=sky1(uS0,d,uSK[0],uSA[0],uSD[0]); if(uSK[1].a>.001)c+=sky1(uS1,d,uSK[1],uSA[1],uSD[1]); if(uSK[2].a>.001)c+=sky1(uS2,d,uSK[2],uSA[2],uSD[2]); if(uSK[3].a>.001)c+=sky1(uS3,d,uSK[3],uSA[3],uSD[3]); return c; }
`;
const HASH = `float hs(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }`;

export function createSky(R, scene, o = {}) {
  const blank = new THREE.DataTexture(new Uint8Array([90, 95, 110, 255]), 1, 1); blank.needsUpdate = true;
  const tex = {}, load = n => { if (tex[n]) return tex[n]; const t = tex[n] = { t: blank, ok: false }; t.p = new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = async () => { try { await im.decode(); } catch (e) {} const x = new THREE.Texture(im); x.flipY = false; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; x.wrapS = THREE.RepeatWrapping; x.colorSpace = THREE.NoColorSpace; x.needsUpdate = true; t.t = x; t.ok = true; R.initTexture(x); dirty = 9; res(); }; im.onerror = () => { console.warn('하늘 없음', n); res(); }; im.src = base + 'sky_' + n + '.webp'; }); return t; };
  const u = { uS0: { value: blank }, uS1: { value: blank }, uS2: { value: blank }, uS3: { value: blank }, uSK: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uSA: { value: [0, 0, 0, 0] }, uSD: { value: [0, 0, 0, 0] }, uSunD: { value: new THREE.Vector3(0, .1, -1) }, uSunC: { value: new THREE.Vector3() }, uMoon: { value: 0 }, uHaze: { value: 0 }, uHazeK: { value: 12 }, uLk };
  const G = { glslVersion: THREE.GLSL3, fog: false, toneMapped: false };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({ ...G, uniforms: u, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'out vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: 'precision highp float; in vec3 vD; out vec4 o; uniform samplerCube uEnv; ' + GLSL_LK + GLSL_SKY + GLSL_HOR + HASH + `
void main(){ vec3 d=normalize(vD); float edge=d.y; d=normalize(vec3(d.x,max(d.y,.0012),d.z)); vec3 c=skyRad(d); c=mix(horizon(uEnv,d),c,smoothstep(.0,.07,d.y)); { float f=uHaze*exp(-max(d.y,0.)*uHazeK); c=mix(c,hazeC(d),f); } float vis=1.-uHaze*exp(-max(d.y,0.)*uHazeK); float mu=dot(normalize(vD),uSunD);
  if(uMoon<.5){ c+=vis*uSunC*(smoothstep(.99992,.99995,mu)*18.+exp((mu-1.)*9000.)*1.6+exp((mu-1.)*700.)*.10); }
  else if(mu>.99){ vec3 x=normalize(cross(vec3(0.,1.,0.),uSunD)), y=cross(uSunD,x); vec2 p=vec2(dot(normalize(vD),x),dot(normalize(vD),y))/.0135; float r=length(p); float m=.62+.38*ns(p*2.1+4.)-.30*smoothstep(.45,.75,ns(p*1.4+9.))+.12*ns(p*7.); c=mix(c,uSunC*m*5.5,smoothstep(1.,.95,r)); c+=uSunC*(exp(-r*.75)*.07+exp(-r*.2)*.012)*step(.95,r); }
  o=vec4(min(c*smoothstep(-.4,-.0,edge)+c*.0,vec3(60.)),1.); }` })); mesh.frustumCulled = false; mesh.renderOrder = 50;   // 불투명한 것들 뒤에 남은 자리만 칠한다
  scene.add(mesh);

  // —— 환경맵: 수평선 아래는 하늘을 비춘 어두운 바다 ——
  const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...G, uniforms: { ...u, uFace: { value: 0 }, uSea: { value: new THREE.Color(.008, .014, .018) } }, depthTest: false, depthWrite: false, vertexShader: 'out vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: 'precision highp float; in vec2 q; out vec4 o; uniform int uFace; uniform vec3 uSea; ' + GLSL_SKY + `void main(){ vec2 p=q; vec3 d; if(uFace==0)d=vec3(1.,-p.y,-p.x); else if(uFace==1)d=vec3(-1.,-p.y,p.x); else if(uFace==2)d=vec3(p.x,1.,p.y); else if(uFace==3)d=vec3(p.x,-1.,-p.y); else if(uFace==4)d=vec3(p.x,-p.y,1.); else d=vec3(-p.x,-p.y,-1.);
  d=normalize(d); vec3 c=skyRad(vec3(d.x,abs(d.y),d.z)); if(d.y<0.){ float F=.03+.97*pow(1.+d.y*.86-.1,5.); c=min(c,vec3(9.))*F+uSea; } o=vec4(min(c,vec3(30.)),1.); }` })); qm.frustumCulled = false; qs.add(qm);
  mesh.material.uniforms.uEnv = { value: cube.texture }; scene.environment = cube.texture; let dirty = 9, tC = 0, tP = 0, last = '';
  const S = { mesh, u, cube, load, tex, ready: n => load(n).p, invalidate() { dirty = 9; },
    // layers: [{ n, w, az, c:[r,g,b] }] 무게가 큰 넷만 쓴다. az = 해/달의 atan(z, x)
    set(layers) { const L = layers.filter(l => l.w > .002).sort((a, b) => b.w - a.w).slice(0, 4), hs = [0, 0, 0], ha = [0, 0, 0]; let tot = 0; for (const l of L) { load(l.n); if (tex[l.n].ok) tot += l.w; }
      // 아직 못 받은 하늘은 받은 것으로 메운다
      const sum = L.reduce((s, l) => s + l.w, 0) || 1; for (let i = 0; i < 4; i++) { const l = L[i], k = u.uSK.value[i]; if (!l || (tot > 0 && !tex[l.n].ok)) { k.w = 0; continue; } const w = tot > 0 ? l.w / tot : l.w / sum; k.set(l.c[0], l.c[1], l.c[2], w); u['uS' + i].value = tex[l.n].t; u.uSA.value[i] = l.az - (SKIES[l.n].du || 0); u.uSD.value[i] = SKIES[l.n].low || 0; }
      for (const l of L) { const w = l.w / sum, i = SKIES[l.n]; for (let j = 0; j < 3; j++) { hs[j] += i.horS[j] * l.c[j] * w; ha[j] += i.horA[j] * l.c[j] * w; } }
      S.horS = hs; S.horA = ha; const key = L.map(l => l.n + l.w.toFixed(2) + l.az.toFixed(2) + l.c.map(x => x.toFixed(2))).join(); if (key !== last) { last = key; dirty = Math.max(dirty, 1); } },
    horS: [1, 1, 1], horA: [1, 1, 1],
    // 바뀐 만큼만: 큐브맵은 0.4초, 재질용 환경맵은 2초마다
    update(now) { if (!dirty) return; const hard = dirty > 1; if (!hard && now - tC < .4) return; tC = now; const rt = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; for (let i = 0; i < 6; i++) { qm.material.uniforms.uFace.value = i; R.setRenderTarget(cube, i); R.render(qs, qc); } R.setRenderTarget(rt); R.autoClear = ac;
      if (hard || now - tP > 2) { tP = now; cube.texture.needsPMREMUpdate = true; dirty = 0; } },
  };
  return S;
}
