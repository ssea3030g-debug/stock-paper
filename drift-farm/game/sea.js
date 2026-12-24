// 바다: 4단 파도 타일(waves.js) + 하늘 환경맵 반사 + 뗏목·섬의 평면 비침 + 물살·거품 시뮬레이션 + 얕은 물·밀려오는 파도
import * as THREE from 'three';
import { Waves, CASC, SWELL, height } from './waves.js';
import { GLSL_HOR } from './sky.js';
import { GLSL_LK, uLk } from './look.js';
const F = x => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : s + '.'; };
const casc = (n, body) => CASC.slice(0, n).map((c, i) => body(i, `mat2(${F(c.c)},${F(-c.s)},${F(c.s)},${F(c.c)})`, c)).join('\n');
const NOISE = `float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),u=fract(p); u=u*u*(3.-2.*u); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),u.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),u.x),u.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),u.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),u.x),u.y),u.z); }
float h2(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }`;
// 배 둘레까지 거리(네모 뗏목 rk=1, 끝이 둥근 선체 rk=0), 섬 해안선까지 거리(isle.js와 같은 공식)
const HULL = `float hullD(vec2 p,vec4 r,vec2 H,float k){ vec2 a=p-r.xy; a=vec2(r.z*a.x-r.w*a.y,r.w*a.x+r.z*a.y); float c=k>.5?0.:H.x*.92; vec2 b=abs(a)-(H-c); return length(max(b,0.))+min(max(b.x,b.y),0.)-c; }`;
const COMMON = GLSL_LK + `uniform vec4 uPlane,uRaft; uniform vec2 uHalfB; uniform float rk; uniform sampler2D uDisp[3],uSl[4]; uniform vec4 uKW; uniform vec4 isl[4],isp[4]; uniform sampler2D uRip; uniform vec4 uRipX;
${HULL}
float raftD(vec2 p){ return max(hullD(p,uRaft,uHalfB,rk),0.); }
float calm(float d){ float w=clamp(d/1.7,0.,1.); return .06+.94*w*w*(3.-2.*w); }
float shoreD(vec2 p){ float m=99.; for(int j=0;j<4;j++){ vec4 I=isl[j]; if(I.z<=0.)continue; vec2 d=p-I.xy; float L=length(d); if(L>I.z*1.4+90.)continue; float a=atan(d.y,d.x); vec4 h=isp[j]; m=min(m,L-I.z*(1.+.12*sin(3.*a+h.x)+.08*sin(5.*a+h.y)+.05*sin(9.*a+h.z))); } return m; }
vec4 rip(vec2 p){ vec2 u=(p-uRipX.xy)*uRipX.z+.5; vec2 e=smoothstep(vec2(.5),vec2(.42),abs(u-.5)); return texture(uRip,u)*e.x*e.y; }`;
// 긴 너울: 높이(z)와 기울기(xy). 위상은 CPU가 배정도로 계산해 넘긴다
const LONG = `uniform vec3 uLong; vec3 longW(vec2 p){ vec3 r=vec3(0.); float th; ${SWELL.map((w, i) => `th=dot(p,vec2(${F(w.x)},${F(w.z)}))+uLong[${i}]; r+=vec3(vec2(${F(-w.x * w.a)},${F(-w.z * w.a)})*sin(th),${F(w.a)}*cos(th));`).join(' ')} return r*uKW[0]; }`;
const VS = `precision highp float; precision highp sampler2D; in vec2 fan; out vec3 vW; out vec2 vP; out float vSh; uniform float uYaw,uHalf,uGrow; ${COMMON} ${LONG}
void main(){ float a=uYaw+fan.x*uHalf; vec2 p=cameraPosition.xz+vec2(sin(a),cos(a))*fan.y; float ds=max(fan.y*uGrow,.01); vec3 D=vec3(0.); float dS=shoreD(p); vSh=dS; float am=.22+.78*smoothstep(-1.,20.,dS);
${casc(3, (i, m, c) => `{ mat2 M=${m}; vec3 d=textureLod(uDisp[${i}],M*p/${F(c.L)},max(0.,log2(ds*float(textureSize(uDisp[${i}],0).x)/${F(c.L)}))).xyz*uKW[${i}]; D.y+=d.y; D.xz+=d.xz*M; }`)}
  D.y+=longW(p).z; D*=am; float d=raftD(p), w=calm(d); float pl=uPlane.x*p.x+uPlane.y*p.y+uPlane.z; float near=smoothstep(3.,0.,d)*uPlane.w; D.y=mix(D.y,pl+(D.y-pl)*w,near); D.xz*=mix(1.,w,near); D.y+=rip(p).x*smoothstep(.0,.25,d);
  // 모래톱으로 밀려 올라오는 물
  float sw=sin(uLk[0].x*.8+dS*.35)*.5+.5; D.y+=smoothstep(4.,0.,abs(dS))*(.02+.05*sw);
  vP=p; vW=vec3(p.x+D.x,D.y,p.y+D.z); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const FS = `precision highp float; precision highp int; precision highp sampler2D; in vec3 vW; in vec2 vP; in float vSh; out vec4 o; uniform samplerCube uEnv; uniform vec3 uSunD; ${COMMON} ${LONG} ${GLSL_HOR}
uniform sampler2D uRefl; uniform mat4 uReflVP; uniform float uReflOn,uFogD,uRain,uCap; uniform vec3 uBody,uKeyC; uniform vec3 lp[6],lc[6]; uniform int nL;
${NOISE}
// 밝은 빛을 색은 지키며 눌러 준다: 해 둘레가 물 위에서 하얀 판으로 타 버리지 않게
vec3 soft(vec3 c,float k,float s){ float l=max(c.r,max(c.g,c.b)); return l>k?c*((k+(l-k)/(1.+(l-k)*s))/l):c; }
vec3 env(vec3 d,float r){ return soft(textureLod(uEnv,d,max(0.,7.2+log2(max(r*r,.0008)))).rgb,.7,.8); }
float ggx(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
void main(){ float T=uLk[0].x;
  float dist=length(cameraPosition-vW); vec3 V=(cameraPosition-vW)/dist; vec2 s=vec2(0.), s1=vec2(0.); float var=.0006, v1=0., jac=1.;
${casc(4, (i, m, c) => `{ mat2 M=${m}; vec4 t=texture(uSl[${i}],M*vP/${F(c.L)}); float K=uKW[${i}]; vec2 q=t.xy*M*K; ${i < 2 ? 's' : 's1'}+=q; ${i < 2 ? 'var' : 'v1'}+=max(t.w-dot(t.xy,t.xy),0.)*K*K; ${i < 3 ? 'jac+=(t.z-1.)*K;' : ''} }`)}
  float dS=vSh, am=.22+.78*smoothstep(-1.,20.,dS); s*=am; var*=am*am; float a1=.45+.55*smoothstep(0.,8.,dS); { vec2 gw=vP+vec2(-.76,.64)*T*1.6; float gu=vn(vec3(gw*.021,T*.02))*.6+vn(vec3(gw*.071,T*.05+7.))*.4; a1*=mix(.62,1.32,smoothstep(.28,.72,gu)); } s1*=a1; v1*=a1*a1; s+=longW(vP).xy; jac=1.+(jac-1.)*am;
  float d=raftD(vP), w=calm(d), nr=smoothstep(3.,0.,d)*uPlane.w; s=mix(s,uPlane.xy+(s-uPlane.xy)*w,nr); var*=mix(1.,w*w,nr); float w1=mix(1.,.82+.18*w,nr); s+=s1*w1; var+=v1*w1*w1;
  float e=1./(uRipX.z*uRipX.w); vec4 rp=rip(vP); { vec2 g=vec2(rip(vP+vec2(e,0.)).x-rip(vP-vec2(e,0.)).x,rip(vP+vec2(0.,e)).x-rip(vP-vec2(0.,e)).x)/(2.*e); s+=g*smoothstep(-.02,.2,d); }
  { vec2 g=vec2(raftD(vP+vec2(.02,0.))-d,raftD(vP+vec2(0.,.02))-d)/.02; float n=vn(vec3(vP*2.1,T*.35)); s+=g*sin(d*30.-T*5.5+n*7.)*.075*exp(-d*2.6)*smoothstep(0.,.05,d)*(.3+n)*uPlane.w; }
  // 빗방울 고리
  if(uRain>.01&&dist<40.){ for(int k=0;k<2;k++){ vec2 X=vP*(k==0?1.9:2.7)+float(k)*7.3, id=floor(X), c=fract(X)-.5-(vec2(h2(id+3.1),h2(id+7.7))-.5)*.5; float t0=T*1.5+h2(id)*7., ph=fract(t0), r=length(c), rr=ph*.42, on=step(h2(id+floor(t0)*1.7+11.),uRain*.9); s+=c/max(r,.02)*sin((r-rr)*70.)*exp(-pow((r-rr)*16.,2.))*(1.-ph)*.55*on*smoothstep(40.,8.,dist); } var+=uRain*.004; }
  float sig=sqrt(var*.5); vec3 N=normalize(vec3(-s.x,1.,-s.y)); float nv0=dot(N,V); vec2 vh=normalize(V.xz+1e-5);
  vec3 refl=vec3(0.); float Fs=0., W=0.; float rr=clamp(sqrt(sig*1.15),.035,.62);
  for(int i=0;i<3;i++){ float k=float(i-1)*1.25; vec3 n=normalize(vec3(-s.x+vh.x*k*sig,1.,-s.y+vh.y*k*sig)); float nv=dot(n,V); float wt=(i==1?1.:.46)*clamp((nv+.04)/(V.y+.04),.06,3.); if(nv<.03){ n=normalize(n+V*(.03-nv)); nv=.03; }
    float f=.02+.98*pow(clamp(1.-nv,0.,1.),5.*exp(-2.69*sig))/(1.+22.7*pow(sig,1.5)); vec3 R=reflect(-V,n); float under=smoothstep(.0,-.25,R.y); R.y=abs(R.y)+.004; vec3 c=env(normalize(R),rr*.8)*mix(1.,.35,under); refl+=c*f*wt; Fs+=f*wt; W+=wt; }
  refl/=max(W,1e-4); Fs/=max(W,1e-4);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; R=normalize(R);
  // 배와 섬이 비친다: 배 둘레는 상자까지 거리로, 나머지는 어림한 거리로 찾는다
  if(uReflOn>.5&&dist<170.){ float t=clamp(dist*.45,2.5,26.); if(uPlane.w>.5&&d<9.){ vec3 pr=vW-vec3(uRaft.x,0.,uRaft.y); pr.xz=vec2(uRaft.z*pr.x-uRaft.w*pr.z,uRaft.w*pr.x+uRaft.z*pr.z); vec3 r3=vec3(uRaft.z*R.x-uRaft.w*R.z,R.y,uRaft.w*R.x+uRaft.z*R.z); vec3 lo=vec3(-uHalfB.x,-.3,-uHalfB.y), hi=vec3(uHalfB.x,3.2,uHalfB.y), inv=1./r3, a=(lo-pr)*inv, b=(hi-pr)*inv, mn=min(a,b), mx=max(a,b); float ta=max(max(mn.x,mn.y),mn.z), te=min(min(mx.x,mx.y),mx.z); if(te>max(ta,0.)) t=clamp(ta,.03,8.)+.12; }
    vec4 pq=uReflVP*vec4(vW+R*t,1.); vec2 ruv=pq.xy/pq.w*.5+.5; vec2 ed=smoothstep(vec2(0.),vec2(.03),ruv)*smoothstep(vec2(1.),vec2(.97),ruv);
    if(pq.w>0.){ vec4 rf=textureLod(uRefl,clamp(ruv,vec2(0.),vec2(1.)),clamp(log2(1.+rr*rr*min(t,8.)*130.),0.,5.)); rf.rgb=min(rf.rgb,vec3(14.)); refl=mix(refl,soft(rf.rgb/max(rf.a,.02),.9,.55)*Fs,clamp(rf.a,0.,1.)*ed.x*ed.y*smoothstep(170.,110.,dist)); } }
  // 물속에서 올라오는 빛: 깊은 바다는 검푸르고, 얕은 곳은 모래가 비쳐 옥빛
  float up=clamp(.5+vW.y*1.1,0.,1.6); vec3 E=textureLod(uEnv,vec3(0.,1.,0.),6.).rgb+uKeyC*.22; float shade=mix(1.,smoothstep(-.1,.9,d),uPlane.w), dp=max(dS+(vn(vec3(vP*.35,3.))-.5)*1.6,0.)*.24;
  vec3 body=E*uBody*(.45+up*.9)*(.25+.75*shade); body+=textureLod(uEnv,normalize(vec3(-V.x,.3,-V.z)),4.).rgb*uBody*vec3(.55,1.,.9)*up*pow(clamp(1.-abs(nv0),0.,1.),2.)*shade;
  float sun=max(uLk[1].y,0.); body+=uKeyC*uBody*vec3(.7,1.5,1.3)*pow(max(dot(-V,normalize(vec3(uLk[1].x,.12,uLk[1].z))),0.),4.)*smoothstep(.05,.7,vW.y)*.8;     // 마루를 뚫고 나온 햇빛
  float shal=exp(-dp*.55); body=mix(body,E*vec3(.030,.115,.105),shal*.85);
  float alpha=mix(1.,1.-exp(-dp*2.1),step(dS,60.)); vec3 c=refl+body*(1.-Fs)*alpha; float A=clamp(alpha*(1.-Fs)+Fs,0.,1.);
  // 해와 달이 물결마다 맺힌다
  { vec3 L=normalize(vec3(uLk[1].x,max(uLk[1].y,.015),uLk[1].z)), H=normalize(L+V); float gl=vn(vec3(vP*13.,T*2.1))*.6+vn(vec3(vP*29.,T*3.3))*.4, a=clamp(sig*1.45,.10,.45), nh=clamp(dot(N,H),0.,1.), f=.02+.98*pow(1.-clamp(dot(V,H),0.,1.),5.); gl=mix(.3+1.5*smoothstep(.38,.68,gl),1.,smoothstep(.03,.12,fwidth(vP.x)+fwidth(vP.y)));   // 물결 한 면이 거울처럼 통째로 번쩍이지 않고 잔물결마다 부서져 반짝인다
    c+=gl*soft(uKeyC*mix(vec3(1.,.80,.56),vec3(1.),min(1.,smoothstep(.10,.55,uLk[1].y)+step(uLk[1].w,.6)))*f*min(ggx(nh,a),140.)*.25/max(nv0,.16)*smoothstep(-.02,.06,dot(N,L)),.5,.85); }
  // 등불·등대
  for(int i=0;i<6;i++){ if(i>=nL)break; vec3 Lv=lp[i]-vW; float r2=dot(Lv,Lv); vec3 L=Lv*inversesqrt(r2), H=normalize(L+V); float a=clamp(sig*1.3,.04,.4), nh=clamp(dot(N,H),0.,1.), nl=max(dot(N,L),0.), f=.02+.98*pow(1.-clamp(dot(V,H),0.,1.),5.); c+=lc[i]/r2*f*min(ggx(nh,a),110.)*.25/max(nv0,.12)*step(0.,nl); c+=lc[i]/r2*uBody*nl*.4; }
  // 거품: 배 물살, 부서지는 마루, 해안으로 밀려오는 줄
  { float fp=length(fwidth(vP)); vec2 wp=vP+s*.12; float n1=vn(vec3(wp*3.1,T*.22)),n2=vn(vec3(wp*7.3,T*.35+3.)),n3=vn(vec3(wp*19.,T*.5)); n2=mix(n2,.5,smoothstep(.05,.16,fp)); n3=mix(n3,.5,smoothstep(.02,.07,fp)); n1=mix(n1,.5,smoothstep(.14,.45,fp));   // 화소보다 잔 무늬는 점으로 반짝이므로 멀어질수록 평균으로 뭉갠다
    float lace=1.-min(abs(n1*.55+n2*.45-.5)*mix(5.,2.2,smoothstep(.03,.2,fp)),1.), n=lace*.66+n3*.34, f=rp.z*smoothstep(-.12,.03,d);
    // 부서지는 마루: 마루에서만 짙고, 바람 아래쪽으로 결을 따라 찢기며 옅어진다
    float cap=0.; if(uCap>.01){ vec2 wd=vec2(.76,-.64), cp=vec2(dot(vP,wd),dot(vP,vec2(-wd.y,wd.x))); float b1=vn(vec3(cp*vec2(.55,1.5),T*.18)), b2=mix(vn(vec3(cp*vec2(1.6,4.6)+s*2.,T*.3+9.)),.5,smoothstep(.10,.35,fp)), br=b1*.55+b2*.45; cap=smoothstep(.78,.12,jac+(1.-br)*.55-.12)*uCap*smoothstep(.30,.62,br); f=max(f,cap*(.25+.60*n)); }
    // 해안: 밀려와 부서지고 물러나며 옅어지는 거품. 띠의 폭과 자리가 해안을 따라 들쭉날쭉하다
    if(dS<14.&&dS>-3.){ float w1=vn(vec3(vP*.13,T*.04)), w2=vn(vec3(vP*.47,T*.09+5.)), x=dS+(w1-.5)*3.4+(w2-.5)*1.3; float ph=T*.105+w1*.55; for(int k=0;k<2;k++){ float q=fract(ph+float(k)*.5), at=(1.-q)*7.-.5, br=smoothstep(.30,.68,vn(vec3(vP*.24,float(k)*9.+floor(ph+float(k)*.5)*3.7))), en=smoothstep(0.,.25,q)*smoothstep(1.,.82,q); f=max(f,smoothstep(.35+q*.75,0.,abs(x-at))*en*br*.72); f=max(f,smoothstep(at+3.2,at,x)*step(at,x)*q*en*(.12+.38*br)*.55); } f=max(f,smoothstep(1.1,.0,abs(dS-.1+(w2-.5)*.7))*(.30+.35*w2)); }
    if(f>.004){ float g1=clamp(f*1.45,0.,.95), a=smoothstep(1.-g1,1.62-g1*.62,n+.22)*(.80-.22*step(f,cap+.001)); a+=f*.16*(.4+.6*n1); vec3 lampE=vec3(0.); if(nL>0){ vec3 q=lp[0]-vW; lampE=lc[0]/max(dot(q,q),.2)*.3; } vec3 fc=(textureLod(uEnv,vec3(0.,1.,0.),6.).rgb*.58+uKeyC*max(uLk[1].y,.08)*.17+lampE*.32)*(.55+.55*n); c=mix(c,fc,a); A=mix(A,1.,a); } }
  // 먼 바다는 수평선 하늘빛으로 스민다
  vec3 hd=normalize(vec3(-V.x,.004,-V.z)); float fg=1.-exp(-uFogD*uFogD*dist*dist); fg=max(fg,(1.-exp(-dist*dist/3.2e6))*.75); if(fg>.003)c=mix(c,mix(horizon(uEnv,hd),hazeC(-V),uHaze),fg); A=mix(A,1.,fg);
  A=clamp(A,0.,1.); c=clamp(c,vec3(0.),vec3(12.)); if(any(equal(floatBitsToUint(vec4(c,A))&0x7f800000u,uvec4(0x7f800000u)))){ c=hazeC(-V)*.1; A=1.; }
  o=vec4(c/max(A,.02),A); }`;
// 물살: r 높이, g 앞 높이, b 거품
const RIP = `precision highp float; precision highp sampler2D; in vec2 q; out vec4 o; uniform sampler2D tex; uniform vec2 uShift,uH; uniform vec4 uC,uR0,uR1; uniform vec4 uSpl[8]; uniform float uN,rk,uOn; ${HULL}
float cov(vec2 p,vec4 r){ return 1.-smoothstep(-.12,.10,hullD(p,r,uH,rk)); }
void main(){ vec2 u=q+uShift, e=vec2(1./uN,0.); vec4 c=texture(tex,u), a=texture(tex,u+e), b=texture(tex,u-e), d=texture(tex,u+e.yx), f=texture(tex,u-e.yx); float av=(a.x+b.x+d.x+f.x)*.25; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))){ c=vec4(0.); a=b=d=f=c; av=0.; }
  vec2 p=uC.xy+(q-.5)*uC.z; float h=c.x+(c.x-c.y)*.988+(av-c.x)*4.*uC.w; h=mix(h,av,.018)*.9985; float dc=uOn>.5?cov(p,uR1)-cov(p,uR0):0.; h+=dc*.030; float fo=mix(c.z,(a.z+b.z+d.z+f.z)*.25,.10)*.988; fo+=abs(dc)*.17;
  for(int i=0;i<8;i++){ if(uSpl[i].z==0.&&uSpl[i].w==0.)continue; vec2 sp=p-uSpl[i].xy; float g=exp(-dot(sp,sp)/.045); h-=g*uSpl[i].z; fo+=g*uSpl[i].w; }
  fo+=max(abs(av-c.x)-.006,0.)*2.; vec2 ed=smoothstep(vec2(.5),vec2(.44),abs(q-.5)); o=vec4(clamp(h,-.3,.3)*ed.x*ed.y,c.x*ed.x*ed.y,clamp(fo,0.,1.2)*ed.x*ed.y,1.); }`;

export function createSea(R, scene, SKY) {
  const waves = new Waves(R, 256), NA = 230, NR = 400, R0 = .35, R1 = 4000, grow = (R1 / R0) ** (1 / (NR - 1)), HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat }, v4 = n => [...Array(n)].map(() => new THREE.Vector4()), v3 = n => [...Array(n)].map(() => new THREE.Vector3());
  const u = { ...SKY.u, uLk, uEnv: { value: SKY.cube.texture }, uPlane: { value: new THREE.Vector4() }, uRaft: { value: new THREE.Vector4(0, 0, 1, 0) }, uHalfB: { value: new THREE.Vector2(1.55, 1.55) }, rk: { value: 1 }, uDisp: { value: waves.rt.slice(0, 3).map(r => r.textures[0]) }, uSl: { value: waves.rt.map(r => r.textures[1]) }, uKW: { value: new THREE.Vector4(1, 1, 1, 1) },
    isl: { value: v4(4) }, isp: { value: v4(4) }, uRip: { value: null }, uRipX: { value: new THREE.Vector4() }, uYaw: { value: 0 }, uHalf: { value: 1 }, uGrow: { value: grow - 1 }, uRefl: { value: null }, uReflVP: { value: new THREE.Matrix4() }, uReflOn: { value: 1 }, uFogD: { value: .002 }, uRain: { value: 0 }, uCap: { value: 0 }, uLong: { value: new THREE.Vector3() }, uBody: { value: new THREE.Color(.010, .021, .026) }, uKeyC: { value: new THREE.Color() }, lp: { value: v3(6) }, lc: { value: v3(6) }, nL: { value: 0 },
    // 게임이 넣는 값
    sw: { value: .7 }, fl: { value: v4(6) } };
  const g = new THREE.BufferGeometry(); { const a = new Float32Array(NA * NR * 2), ix = new Uint32Array((NA - 1) * (NR - 1) * 6); let p = 0; for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { a[p++] = i / (NA - 1) * 2 - 1; a[p++] = R0 * grow ** j; } p = 0; for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NA - 1; i++) { const q = j * NA + i; ix.set([q, q + NA, q + 1, q + 1, q + NA, q + NA + 1], p); p += 6; } g.setAttribute('fan', new THREE.BufferAttribute(a, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); }
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: true, toneMapped: false })); mesh.frustumCulled = false; mesh.renderOrder = -20; scene.add(mesh);
  // —— 물살 ——
  const RN = 320, RS = 36, rt = [0, 1].map(() => new THREE.WebGLRenderTarget(RN, RN, { ...HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); u.uRip.value = rt[0].texture; u.uRipX.value.set(0, 0, 1 / RS, RN);
  const mR = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'out vec2 q; void main(){ q=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: RIP, uniforms: { tex: { value: null }, uShift: { value: new THREE.Vector2() }, uH: u.uHalfB, rk: u.rk, uOn: { value: 1 }, uC: { value: new THREE.Vector4(0, 0, RS, .11) }, uR0: { value: new THREE.Vector4(0, 0, 1, 0) }, uR1: { value: new THREE.Vector4(0, 0, 1, 0) }, uSpl: { value: v4(8) }, uN: { value: RN } } });
  const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mR); qm.frustumCulled = false; qs.add(qm); let acc = 0, spl = [], boat = null, warp = true;
  function ripple(dt, t, cx0, cz0) {
    acc = Math.min(acc + dt, .05); const n = Math.floor(acc * 60); acc -= n / 60; if (!n) return; const m = mR.uniforms, dx = RS / RN, a = m.uR1.value.clone(), b = u.uRaft.value; if (warp || Math.hypot(a.x - b.x, a.y - b.y) > 6) { a.copy(b); m.uR1.value.copy(b); warp = false; }
    const S = spl.splice(0, 8), fl = u.fl.value; for (let k = 0; k < 8; k++) { const v = m.uSpl.value[k]; if (S[k]) v.set(S[k][0], S[k][1], S[k][2] / n, S[k][3] / n); else { const f = fl[k]; if (f && f.z > 0) v.set(f.x, f.y, .0016 * Math.sin(t * 2.6 + f.w), .004); else v.set(0, 0, 0, 0); } }
    for (let i = 1; i <= n; i++) { m.uR0.value.copy(m.uR1.value); m.uR1.value.lerpVectors(a, b, i / n); const cx = Math.round(cx0 / dx) * dx, cz = Math.round(cz0 / dx) * dx, X = u.uRipX.value; m.uShift.value.set((cx - X.x) / RS, (cz - X.y) / RS); X.x = cx; X.y = cz; m.uC.value.set(cx, cz, RS, .11); m.tex.value = rt[0].texture; R.setRenderTarget(rt[1]); R.render(qs, qc); rt.reverse(); }
    u.uRip.value = rt[0].texture;
  }
  // —— 물에 비친 모습 ——
  const vcam = new THREE.PerspectiveCamera(), pl = new THREE.Plane(), clip = new THREE.Vector4(), q4 = new THREE.Vector4(), look = new THREE.Vector3(), dir = new THREE.Vector3(); let refl = null; const hide = new Set();
  // 흔들리는 반 해상도 비침에서 점으로도 안 보이는 먼 물체는 뺀다. 그림자도 이 단계에서 그려지므로 그림자 범위(60m) 안은 건드리지 않는다
  const bs = new THREE.Sphere();
  function cull(o, p, off) {
    if (!o.visible) return; if (o.children.length) { for (const c of o.children) cull(c, p, off); return; } if (o.userData.pickGlow) { o.visible = false; off.push(o); return; }   // 주울 것의 빛무리
    if (!o.isMesh || o.isSkinnedMesh) return; if (o.userData.noRefl) { o.visible = false; off.push(o); return; }   // 풀 카드처럼 물결에 묻혀 안 보이는 것
    if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); bs.copy(o.boundingSphere); } else { const g = o.geometry; if (!g.attributes.position) return; if (!g.boundingSphere) g.computeBoundingSphere(); bs.copy(g.boundingSphere); }
    const d = bs.applyMatrix4(o.matrixWorld).center.distanceTo(p); if (d > 60 && bs.radius < d * .03) { o.visible = false; off.push(o); }
  }
  function reflect(cam, post) {
    const w = post.w >> 1, h = post.h >> 1; if (!refl || refl.width !== w || refl.height !== h) { if (refl) refl.dispose(); refl = new THREE.WebGLRenderTarget(w, h, { ...HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); u.uRefl.value = refl.texture; }
    const py = boat ? boat.y : 0; cam.updateMatrixWorld(); cam.getWorldDirection(dir); vcam.near = cam.near; vcam.far = 260; vcam.fov = cam.fov; vcam.aspect = cam.aspect; vcam.updateProjectionMatrix(); vcam.projectionMatrix.copy(cam.projectionMatrix);
    vcam.position.set(cam.position.x, 2 * py - cam.position.y, cam.position.z); look.copy(cam.position).add(dir); look.y = 2 * py - look.y; vcam.up.set(0, 1, 0).applyQuaternion(cam.quaternion); vcam.up.y *= -1; vcam.up.negate(); vcam.up.set(0, -1, 0); vcam.lookAt(look); vcam.updateMatrixWorld(); vcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse); u.uReflVP.value.multiplyMatrices(vcam.projectionMatrix, vcam.matrixWorldInverse);
    // 물 아래 것은 비치지 않게 가까운 면을 수면에 맞춘다
    pl.set(dir.set(0, 1, 0), -(py - .04)); pl.applyMatrix4(vcam.matrixWorldInverse); clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const P = vcam.projectionMatrix, E = P.elements; q4.set((Math.sign(clip.x) + E[8]) / E[0], (Math.sign(clip.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]); clip.multiplyScalar(2 / clip.dot(q4)); E[2] = clip.x; E[6] = clip.y; E[10] = clip.z + 1; E[14] = clip.w;
    const off = []; for (const o of [mesh, SKY.mesh, ...hide]) if (o.visible) { o.visible = false; off.push(o); } cull(scene, cam.position, off); const bg = scene.background; scene.background = null;
    R.setRenderTarget(refl); R.setClearColor(0, 0); R.autoClear = true; R.render(scene, vcam); for (const o of off) o.visible = true; scene.background = bg; R.shadowMap.autoUpdate = false;
  }
  const c3 = new THREE.Vector3(), up = new THREE.Vector3(), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const shoreD = (x, z) => { let m = 99; u.isl.value.forEach((I, j) => { if (I.z <= 0) return; const dx = x - I.x, dz = z - I.y, a = Math.atan2(dz, dx), h = u.isp.value[j]; m = Math.min(m, Math.hypot(dx, dz) - I.z * (1 + .12 * Math.sin(3 * a + h.x) + .08 * Math.sin(5 * a + h.y) + .05 * Math.sin(9 * a + h.z))); }); return m; };
  const S = { mesh, u, hide, waves, on: true,
    // 물 위 한 점의 높이 (긴 두 단만)
    heightAt(x, z, t) { return height(x, z, t, u.uKW.value.x, u.uKW.value.y) * (.22 + .78 * ss(-1, 20, shoreD(x, z))); },
    splash(x, z, h = .03, foam = .25) { if (spl.length < 24) spl.push([x, z, h, foam]); },
    // 배: 물에 닿는 네모의 가운데(월드), 반폭, 방향, 기울기를 담은 물체
    setBoat(o, cx, cz, hw, hd, yaw, rk, line = .06) { if (!o) { boat = null; u.uPlane.value.w = 0; return; } up.set(0, 1, 0).applyQuaternion(o.quaternion); const ax = -up.x / up.y, az = -up.z / up.y, y = o.position.y + line; boat = { y }; u.uPlane.value.set(ax, az, y - ax * o.position.x - az * o.position.z, 1); u.uRaft.value.set(cx, cz, Math.cos(yaw), Math.sin(yaw)); u.uHalfB.value.set(hw, hd); u.rk.value = rk; },
    setLights(a) { a.slice(0, 6).forEach((L, i) => { u.lp.value[i].copy(L.p); u.lc.value[i].set(L.c.r * L.i, L.c.g * L.i, L.c.b * L.i); }); u.nL.value = Math.min(6, a.length); },
    // 그리기 직전에 한 번 (post.before)
    render(cam, post, t, dt) {
      const K = u.sw.value / .75; u.uKW.value.set(K, Math.pow(K, .75), Math.pow(K, .4), Math.pow(K, .3)); SWELL.forEach((w, i) => u.uLong.value.setComponent(i, w.ph - (w.om * t) % (2 * Math.PI))); u.uCap.value = ss(.95, 1.55, u.sw.value);
      const rt0 = R.getRenderTarget(), ac = R.autoClear, sa = R.shadowMap.autoUpdate; R.autoClear = false; R.shadowMap.autoUpdate = false; SKY.update(performance.now() / 1000); waves.update(t); ripple(dt, t, boat ? u.uRaft.value.x : cam.position.x, boat ? u.uRaft.value.y : cam.position.z);
      cam.updateMatrixWorld(); cam.getWorldDirection(dir); const yaw = Math.atan2(dir.x, dir.z); let half = 0; for (const x of [-1, 1]) for (const y of [-1, 1]) { c3.set(x, y, .5).unproject(cam).sub(cam.position); let a = Math.atan2(c3.x, c3.z) - yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); half = Math.max(half, Math.abs(a)); } u.uYaw.value = yaw; u.uHalf.value = Math.min(3.1416, half * 1.04 + .10);
      R.shadowMap.autoUpdate = sa; u.uReflOn.value = post.samples > 0 && S.on ? 1 : 0; if (u.uReflOn.value) reflect(cam, post); R.autoClear = ac; R.setRenderTarget(rt0);
    },
  };
  return S;
}
