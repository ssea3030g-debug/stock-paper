// 마지막 단계: 물 비침 → 본 화면(HDR, 계단 제거) → 번짐 → 노출 → AgX 표 → 낟알. 톤매핑은 여기서 한 번만.
import * as THREE from 'three';
const VS = 'out vec2 q; void main(){ q=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }';
const DOWN = `precision highp float; in vec2 q; out vec4 o; uniform sampler2D tex; uniform vec2 px; uniform float first,uExp; bool bad(vec3 c){ return any(equal(floatBitsToUint(c)&0x7f800000u,uvec3(0x7f800000u))); }
vec3 g(float x,float y){ vec3 c=texture(tex,q+vec2(x,y)*px).rgb; if(bad(c))c=vec3(0.); if(first>.5){ c=clamp(c,vec3(0.),vec3(30.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,2.6,l*uExp)*.96+.04; c/=1.+l*.03; } return c; }
void main(){ vec3 a=g(-2.,2.),b=g(0.,2.),c=g(2.,2.),d=g(-2.,0.),e=g(0.,0.),f=g(2.,0.),h=g(-2.,-2.),i=g(0.,-2.),j=g(2.,-2.),k=g(-1.,1.),l=g(1.,1.),m=g(-1.,-1.),n=g(1.,-1.); o=vec4(e*.125+(a+c+h+j)*.03125+(b+d+f+i)*.0625+(k+l+m+n)*.125,1.); }`;
const UP = `precision highp float; in vec2 q; out vec4 o; uniform sampler2D tex; uniform vec2 px; void main(){ vec3 c=texture(tex,q).rgb*4.; c+=(texture(tex,q+vec2(px.x,0.)).rgb+texture(tex,q-vec2(px.x,0.)).rgb+texture(tex,q+vec2(0.,px.y)).rgb+texture(tex,q-vec2(0.,px.y)).rgb)*2.; c+=texture(tex,q+px).rgb+texture(tex,q-px).rgb+texture(tex,q+vec2(px.x,-px.y)).rgb+texture(tex,q+vec2(-px.x,px.y)).rgb; o=vec4(c/16.*.8,1.); }`;
const FIN = `precision highp float; in vec2 q; out vec4 o; uniform sampler2D tex,bloom,lut; uniform float uTime,uExp,uBloom,uVig,uSat; uniform vec2 uRes;
bool bad(vec3 c){ return any(equal(floatBitsToUint(c)&0x7f800000u,uvec3(0x7f800000u))); }
vec3 pick(vec2 p){ vec3 c=texture(tex,p).rgb; if(!bad(c))return c; vec2 e=1.5/uRes; vec3 s=vec3(0.); float n=0.; for(int i=0;i<4;i++){ vec3 a=texture(tex,p+e*vec2(i<2?1.:-1.,(i&1)==0?1.:-1.)).rgb; if(!bad(a)){ s+=a; n+=1.; } } return s/max(n,1.); }
vec3 agx(vec3 c){ vec3 t=clamp((log2(max(c,vec3(1e-7))/.18)+10.)/16.5,0.,1.); float b=t.b*31., b0=floor(b); vec2 uv=vec2((t.r*31.+.5)/1024.,(t.g*31.+.5)/32.); return mix(texture(lut,uv+vec2(b0/32.,0.)).rgb,texture(lut,uv+vec2(min(b0+1.,31.)/32.,0.)).rgb,b-b0); }
float h(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
void main(){ vec3 c=max(pick(q),vec3(0.))+texture(bloom,q).rgb*uBloom; c*=uExp; float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,uSat),vec3(0.)); c=agx(c); vec2 p=q*2.-1.; c*=1.-uVig*pow(dot(p,p),1.3);
  float g=h(q*uRes+fract(uTime*7.13)*191.)+h(q*uRes*.5+fract(uTime*3.7)*77.)-1.; c+=g*.016*(1.1-c); o=vec4(c,1.); }`;
let LUT = null; const lut = () => { if (LUT) return LUT; const t = LUT = new THREE.Texture(); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; const im = new Image(); im.crossOrigin = 'anonymous'; t.userData.done = new Promise(r => { im.onload = () => { t.image = im; t.needsUpdate = true; r(); }; im.onerror = r; }); im.src = new URL('./tex/agx.png', import.meta.url).href; return t; };

export class Post {
  constructor(R, scene, camera, o = {}) {
    this.R = R; this.scene = scene; this.camera = camera; this.samples = 4; this.maxpx = o.maxpx || 3.4e6; this.before = null; this.bl = []; this.w = this.h = 0;
    R.toneMapping = THREE.NoToneMapping; const g = { glslVersion: THREE.GLSL3, vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false }, u = this.u = { exp: { value: .9 }, bloom: { value: .085 }, vig: { value: .14 }, sat: { value: 1 } };
    this.mD = new THREE.ShaderMaterial({ ...g, fragmentShader: DOWN, uniforms: { tex: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, uExp: u.exp } });
    this.mU = new THREE.ShaderMaterial({ ...g, fragmentShader: UP, uniforms: { tex: { value: null }, px: { value: new THREE.Vector2() } }, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.mF = new THREE.ShaderMaterial({ ...g, fragmentShader: FIN, uniforms: { tex: { value: null }, bloom: { value: null }, lut: { value: lut() }, uTime: { value: 0 }, uExp: u.exp, uBloom: u.bloom, uVig: u.vig, uSat: u.sat, uRes: { value: new THREE.Vector2() } } });
    this.qs = new THREE.Scene(); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.qm.frustumCulled = false; this.qs.add(this.qm); this.ready = lut().userData.done;
  }
  get exposure() { return this.u.exp.value; } set exposure(v) { this.u.exp.value = v; }
  setSize(w, h, pr = 1, samples = 4) {                 // w, h: 화면 크기, pr: 배율. 캔버스 크기는 부르는 쪽이 정한다
    const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)); if (W === this.w && H === this.h && samples === this.samples && this.main) return; this.w = W; this.h = H; this.samples = samples; this.dispose();
    const HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.main = new THREE.WebGLRenderTarget(W, H, { ...HF, samples });
    for (let i = 0, a = W, b = H; i < 6 && b > 12; i++) { a >>= 1; b >>= 1; this.bl.push(new THREE.WebGLRenderTarget(a, b, { ...HF, depthBuffer: false })); }
  }
  dispose() { [this.main, ...this.bl].forEach(t => t && t.dispose()); this.bl = []; this.main = null; }
  pass(m, rt) { this.qm.material = m; this.R.setRenderTarget(rt); this.R.render(this.qs, this.qc); }
  render(out = null) {
    const R = this.R, { mD, mU, mF, bl } = this, ac = R.autoClear, sa = R.shadowMap.autoUpdate; if (!this.main) return;
    if (this.before) this.before(R, this.scene, this.camera, this);
    R.autoClear = true; R.setRenderTarget(this.main); R.render(this.scene, this.camera); R.shadowMap.autoUpdate = false; R.autoClear = false;
    let src = this.main; bl.forEach((b, i) => { mD.uniforms.tex.value = src.texture; mD.uniforms.px.value.set(1 / src.width, 1 / src.height); mD.uniforms.first.value = i ? 0 : 1; this.pass(mD, b); src = b; });
    for (let i = bl.length - 1; i > 0; i--) { mU.uniforms.tex.value = bl[i].texture; mU.uniforms.px.value.set(1 / bl[i].width, 1 / bl[i].height); this.pass(mU, bl[i - 1]); }
    mF.uniforms.tex.value = this.main.texture; mF.uniforms.bloom.value = bl[0].texture; mF.uniforms.uRes.value.set(this.w, this.h); mF.uniforms.uTime.value = performance.now() / 1000 % 100; this.pass(mF, out); R.autoClear = ac; R.shadowMap.autoUpdate = sa; R.setRenderTarget(null);
  }
}
