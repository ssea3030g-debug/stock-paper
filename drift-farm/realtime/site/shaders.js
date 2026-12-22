// 셰이더 모음. 빛의 단위는 블렌더 장면과 같고, 노출 -0.95와 AgX는 마지막에 한 번만 적용한다.
import { CASC } from './waves.js';
const f = x => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : s + '.'; };
export const COMMON = `
precision highp float; precision highp int;
uniform sampler2D uSky; uniform samplerCube uEnv; uniform vec3 uSH[9]; uniform vec3 uLampW; uniform float uFlick; uniform float uTime;
const vec3 LAMPC = vec3(1.,.5,.18); const float LAMPI = .88;   // I/π, 구운 값과 맞춘 세기
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 skyTex(vec3 d){
  float c=-.2756374, s=-.9612617; vec2 p=vec2(d.x,-d.z); p=vec2(p.x*c-p.y*s,p.x*s+p.y*c);
  vec2 uv=vec2(.5-atan(p.y,p.x)/6.2831853, (.5-asin(clamp(d.y,-.12,1.))/3.14159265)*4096./2248.);
  vec3 v=pow(textureLod(uSky,uv,0.).rgb,vec3(2.2)); return 1.5*v/max(1.-v,.012)*.55; }
vec3 sh(vec3 n){ return max(uSH[0]*.282095+uSH[1]*.488603*n.y+uSH[2]*.488603*n.z+uSH[3]*.488603*n.x+uSH[4]*1.092548*n.x*n.y+uSH[5]*1.092548*n.y*n.z+uSH[6]*.315392*(3.*n.z*n.z-1.)+uSH[7]*1.092548*n.x*n.z+uSH[8]*.546274*(n.x*n.x-n.y*n.y),vec3(.004)); }
vec3 env(vec3 d,float r){ return textureLod(uEnv,d,max(0.,8.2+log2(max(r*r,.0008)))).rgb; }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),u=fract(p); u=u*u*(3.-2.*u); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),u.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),u.x),u.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),u.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),u.x),u.y),u.z); }
float ggx(float nh,float a){ float a2=a*a, d=(nh*a2-nh)*nh+1.; return a2/(3.14159265*d*d); }
vec3 envBRDF(vec3 f0,float r,float nv){ vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; vec2 ab=vec2(-1.04,1.04)*a+q.zw; return f0*ab.x+ab.y; }
`;
export const QUAD_VS = 'out vec2 q; void main(){ q=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }';
export const SKY_VS = 'out vec3 vD; uniform mat4 uInvVP; void main(){ vec4 a=uInvVP*vec4(position.xy,1.,1.); vD=a.xyz/a.w-cameraPosition; gl_Position=vec4(position.xy,1.,1.); }';
export const SKY_FS = COMMON + 'in vec3 vD; out vec4 o; void main(){ vec3 d=normalize(vD); d.y=max(d.y,.0012); o=vec4(skyTex(normalize(d)),1.); }';
// 반사·간접광용 큐브맵. 수평선 아래는 하늘을 비춘 어두운 바다
export const CUBE_FS = COMMON + `in vec2 q; out vec4 o; uniform int uFace; void main(){ vec2 p=q*2.-1.; vec3 d;
  if(uFace==0)d=vec3(1.,-p.y,-p.x); else if(uFace==1)d=vec3(-1.,-p.y,p.x); else if(uFace==2)d=vec3(p.x,1.,p.y); else if(uFace==3)d=vec3(p.x,-1.,-p.y); else if(uFace==4)d=vec3(p.x,-p.y,1.); else d=vec3(-p.x,-p.y,-1.);
  d=normalize(d); vec3 c=skyTex(vec3(d.x,abs(d.y),d.z)); if(d.y<0.){ float F=.02+.98*pow(1.+d.y*.86-.1,5.); c=min(c,vec3(9.))*F+vec3(.008,.014,.018); } o=vec4(min(c,vec3(60.)),1.); }`;

// ---------- 뗏목과 등대 ----------
export const OBJ_VS = `
#ifdef UV1
in vec2 uv1; out vec2 vUv1; uniform vec4 uUv1X;
#else
in vec4 bake; in vec4 lampv; out vec4 vBake; out vec3 vLampB;
#endif
in vec4 pos; in vec4 nor; in vec2 uvq; out vec2 vUv; out vec3 vW, vL, vN; uniform vec3 uLo, uSize; uniform vec4 uUvX; uniform float uTime; uniform mat3 uNM;
void main(){ vec3 p=uLo+pos.xyz*uSize; vL=p;
#ifdef LEAF
  float k=max(p.y-.50,0.); vec2 g=vec2(sin(uTime*1.7+p.x*5.+p.z*3.),sin(uTime*1.3+p.z*6.+1.))*.5+vec2(sin(uTime*4.1+p.x*17.),sin(uTime*3.7+p.z*19.))*.18; p.xz+=g*k*.055; p.y+=sin(uTime*2.9+p.x*23.+p.z*11.)*k*.012;
#endif
  vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=uNM*nor.xyz; vUv=uUvX.xy+uvq*uUvX.zw;
#ifdef UV1
  vUv1=uUv1X.xy+uv1*uUv1X.zw;
#else
  vBake=bake; vLampB=lampv.rgb;
#endif
  gl_Position=projectionMatrix*viewMatrix*w; }`;
export const OBJ_FS = COMMON + `
#ifdef UV1
in vec2 vUv1; uniform sampler2D uLmSky,uLmMix; uniform vec3 uLampTint;
#else
in vec4 vBake; in vec3 vLampB;
#endif
in vec2 vUv; in vec3 vW,vL,vN; out vec4 o; uniform sampler2D uD,uN,uR; uniform vec3 uTint; uniform float uNs,uClip; uniform mat3 uRaftInv;
const float SK=4., LK=8.;
// 갑판에 비치는 화분·상자·양동이·기둥 (상자 근사)
uniform vec4 uHero; uniform vec3 uFeet[2];
#ifndef FAR
// 주인공이 드리우는 그늘: 발밑, 몸 둘레, 등불 그림자
float heroSky(vec3 p){ float o=1.; for(int i=0;i<2;i++){ vec3 d=p-uFeet[i]; o*=1.-.62*exp(-dot(d*vec3(1.,2.2,1.),d*vec3(1.,2.2,1.))/.011)*smoothstep(-.06,.0,.03-d.y+.0); } vec2 h=p.xz-uHero.xy; return o*(1.-.30*exp(-dot(h,h)/.075)*step(p.y,1.)); }
float heroLamp(vec3 p,vec3 l){ vec2 a=p.xz,b=l.xz-a; float t=clamp(dot(uHero.xy-a,b)/max(dot(b,b),1e-4),0.,1.), y=mix(p.y,l.y,t), d=length(a+b*t-uHero.xy); float r=y<.95?.11:.17; return 1.-(1.-smoothstep(r*.6,r+.03+.10*t,d))*smoothstep(.02,.10,t)*step(y,1.75); }
#endif
float slab(vec3 p,vec3 d,vec3 c,vec3 h,float a){ float cs=cos(a),sn=sin(a); p-=c; p=vec3(cs*p.x-sn*p.z,p.y,sn*p.x+cs*p.z); d=vec3(cs*d.x-sn*d.z,d.y,sn*d.x+cs*d.z);
  vec3 i=1./(d+vec3(1e-5)), t0=(-h-p)*i, t1=(h-p)*i, a0=min(t0,t1), b0=max(t0,t1); float n=max(max(a0.x,a0.y),a0.z), x=min(min(b0.x,b0.y),b0.z); n=max(n,0.); return smoothstep(-.10*n-.004,.10*n+.012,x-n)*step(.0,x)*step(.01,x); }
void main(){
  if(vW.y<uClip) discard;
  float dist=length(cameraPosition-vW); vec3 V=(cameraPosition-vW)/dist, Ng=normalize(vN);
#ifdef LEAF
  if(!gl_FrontFacing) Ng=-Ng;
#endif
  vec3 N=Ng, alb; float rough=.8, metal=0.;
#ifdef ROPE
  float n1=vn(vL*420.), n2=vn(vL*vec3(900.,900.,900.)+7.), fd=smoothstep(9.,2.5,dist); float nn=mix(.5,n1*.65+n2*.35,fd); alb=mix(vec3(.07,.045,.022),vec3(.36,.27,.16),smoothstep(.1,.9,nn)); rough=.85;
#elif defined(TOWER)
  float nn=vn(vW*.5)*.5+vn(vW*1.1)*.28+vn(vW*2.7)*.22; alb=mix(vec3(.22,.19,.16),vec3(.62,.58,.52),smoothstep(.35,.6,nn));
#else
  alb=texture(uD,vUv).rgb*uTint; vec3 arm=texture(uR,vUv).rgb; rough=arm.g;
  #ifdef METAL
  metal=arm.b;
  #endif
  vec3 tn=texture(uN,vUv).xyz*2.-1.; tn.xy*=uNs;
  vec3 dp1=dFdx(vW),dp2=dFdy(vW); vec2 du1=dFdx(vUv),du2=dFdy(vUv); vec3 p2=cross(dp2,Ng),p1=cross(Ng,dp1); vec3 T=p2*du1.x+p1*du2.x, B=-(p2*du1.y+p1*du2.y); float im=max(dot(T,T),dot(B,B));
  if(im>0.){ im=inversesqrt(im); N=normalize(T*im*tn.x+B*im*tn.y+Ng*max(tn.z,.05)); }
#endif
#ifdef UV1
  vec3 mx=texture(uLmMix,vUv1).rgb, sk=texture(uLmSky,vUv1).rgb; sk*=sk*SK; float ao=mx.g; vec3 lp=mx.r*mx.r*LK*uLampTint;
#else
  vec3 sk=vBake.rgb*vBake.rgb*SK; float ao=vBake.a; vec3 lp=vLampB*vLampB*LK;
#ifdef ROPE
  sk*=2.3; lp*=2.;
#endif
#endif
  lp*=1.25;
#ifdef WET
  float wet=mx.b; float grain=lum(alb); wet=clamp(wet*1.15-(1.-smoothstep(.02,.22,grain))*.0,0.,1.); alb*=mix(vec3(1.),vec3(.36,.33,.31),wet); rough=mix(rough,.16+.22*rough*rough,wet); N=normalize(mix(N,Ng,wet*.35));
#endif
  float nv=clamp(dot(N,V),.02,1.); if(dot(N,V)<0.02) N=normalize(N+V*(.03-dot(N,V)));
  // 하늘빛: 구운 값 × 노멀맵 비율
  
#ifdef FAR
  vec3 e0=sh(Ng);
#else
  vec3 e0=sh(normalize(uRaftInv*Ng));
#endif
  vec3 rat=clamp(sh(N)/e0,vec3(.2),vec3(4.)); vec3 dif=sk*rat;
#ifndef FAR
  lp*=heroLamp(vL,vec3(1.08,1.,.41));
#endif
  vec3 Ld=uLampW-vW; float r2=max(dot(Ld,Ld),.0006); vec3 L=Ld*inversesqrt(r2); float gl=dot(Ng,L), nl=dot(N,L);
  dif+=lp*uFlick*clamp((nl+.12)/(max(gl,0.)+.12),0.,2.2);
#ifdef LEAF
  dif+=(sh(-N)*ao*.5+LAMPC*LAMPI*uFlick*max(-gl,0.)/r2*ao*.35)*vec3(.75,1.,.35); alb*=vec3(.95,1.,.9);
#endif
  
#ifndef FAR
  { float hs=heroSky(vL); dif=mix(dif,dif*hs,.85); ao*=hs; }
#endif
  vec3 f0=mix(vec3(.04),alb,metal), R=reflect(-V,N); float al=rough*rough;
  float open=clamp(lum(sk)/lum(e0),0.,1.), so=clamp(pow(nv+ao,exp2(-16.*al-1.))-1.+ao,0.,1.)*mix(.35+.65*open,1.,.25);
  vec3 er=env(R,rough);
#ifdef DECK
  if(vL.y>.03){ vec3 rl=uRaftInv*R; if(rl.y>.0){ float b=slab(vL,rl,vec3(-.52,.34,-.12),vec3(.50,.24,.21),.16); b=max(b,slab(vL,rl,vec3(.98,.26,-.42),vec3(.33,.155,.165),-.35)); b=max(b,slab(vL,rl,vec3(.425,.27,-.615),vec3(.14,.155,.14),.4)); b=max(b,.95*slab(vL,rl,vec3(uHero.x,.95,uHero.y),vec3(.17,.82,.13),uHero.z)); b=max(b,.9*slab(vL,rl,vec3(1.36,.76,.40),vec3(.033,.69,.031),.0)); er*=1.-.93*b; } }
#endif
  vec3 sp=er*envBRDF(f0,rough,nv)*so;
  // 등불 반짝임: 구운 등불빛에서 그림자 비율을 되찾아 쓴다
  if(nl>0.){ float sd=clamp(lp.r/(LAMPI*max(gl,.05)/r2)*1.25,0.,1.); vec3 Hh=normalize(L+V); float a2=max(al,.012), nh=clamp(dot(N,Hh),0.,1.), vh=clamp(dot(V,Hh),0.,1.); vec3 F=f0+(1.-f0)*pow(1.-vh,5.); float k=a2*.5; sp+=LAMPC*LAMPI*3.14159*uFlick/r2*sd*F*min(ggx(nh,a2),60.)*nl*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }
  vec3 c=alb*(1.-metal)*dif+sp;
#ifdef FAR
  c=mix(c,vec3(.42,.36,.40),1.-exp(-dist*.00164));
#endif
#ifdef METAL
  c+=alb*metal*lp*uFlick*.25;
#endif
  o=vec4(min(c,vec3(40.)),1.); }`;

// ---------- 바다 ----------
const casc = (n, body) => CASC.slice(0, n).map((c, i) => { const m = `mat2(${f(c.c)},${f(-c.s)},${f(c.s)},${f(c.c)})`; return body(i, m, c); }).join('\n');
const SEA_COMMON = `uniform vec4 uPlane; uniform vec4 uRaft; uniform sampler2D uDisp[3], uSl[4];
float raftD(vec2 p){ vec2 q=p-uRaft.xy; q=vec2(uRaft.z*q.x-uRaft.w*q.y,uRaft.w*q.x+uRaft.z*q.y); return length(max(abs(q)-vec2(1.42,1.45),0.)); }
uniform sampler2D uRip; uniform vec4 uRipX; vec4 rip(vec2 p){ vec2 u=(p-uRipX.xy)*uRipX.z+.5; vec2 e=smoothstep(vec2(.5),vec2(.42),abs(u-.5)); return texture(uRip,u)*e.x*e.y; }
float calm(float d){ float w=clamp(d/1.7,0.,1.); return .06+.94*w*w*(3.-2.*w); }`;
export const SEA_VS = `precision highp float; precision highp sampler2D; in vec2 fan; out vec3 vW; out vec2 vP; uniform float uYaw,uHalf,uGrow; ${SEA_COMMON}
void main(){ float a=uYaw+fan.x*uHalf; vec2 p=cameraPosition.xz+vec2(sin(a),cos(a))*fan.y; float ds=max(fan.y*uGrow,.01); vec3 D=vec3(0.);
${casc(3, (i, m, c) => `{ mat2 M=${m}; vec3 d=textureLod(uDisp[${i}],M*p/${f(c.L)},max(0.,log2(ds*float(textureSize(uDisp[${i}],0).x)/${f(c.L)}))).xyz; D.y+=d.y; D.xz+=d.xz*M; }`)}
  float d=raftD(p), w=calm(d); float pl=uPlane.x*p.x+uPlane.y*p.y+uPlane.z; float near=smoothstep(3.,0.,d); D.y=mix(D.y,pl+(D.y-pl)*w,near); D.xz*=mix(1.,w,near); D.y+=rip(p).x*smoothstep(.0,.25,d);
  vP=p; vW=vec3(p.x+D.x,D.y,p.y+D.z); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
export const SEA_FS = COMMON + `precision highp sampler2D; in vec3 vW; in vec2 vP; out vec4 o; ${SEA_COMMON}
uniform sampler2D uRefl; uniform mat4 uReflVP; uniform float uReflLod; uniform vec3 uBeacon; uniform float uBeaconI;
float sunk(vec3 P,vec3 L){ return 1.; }
void main(){
  float dist=length(cameraPosition-vW); vec3 V=(cameraPosition-vW)/dist; vec2 s=vec2(0.), s1=vec2(0.); float var=.0006, v1=0.;
${casc(4, (i, m, c) => `{ mat2 M=${m}; vec4 t=texture(uSl[${i}],M*vP/${f(c.L)}); vec2 q=t.xy*M; ${i < 2 ? 's' : 's1'}+=q; ${i < 2 ? 'var' : 'v1'}+=max(t.w-dot(t.xy,t.xy),0.); }`)}
  float d=raftD(vP), w=calm(d), nr=smoothstep(3.,0.,d); s=mix(s,uPlane.xy+(s-uPlane.xy)*w,nr); var*=mix(1.,w*w,nr); float w1=mix(1.,.82+.18*w,nr); s+=s1*w1; var+=v1*w1*w1;
  // 노와 뗏목이 일으킨 물살
  float e=1./(uRipX.z*uRipX.w); vec4 rp=rip(vP); { vec2 g=vec2(rip(vP+vec2(e,0.)).x-rip(vP-vec2(e,0.)).x,rip(vP+vec2(0.,e)).x-rip(vP-vec2(0.,e)).x)/(2.*e); s+=g*smoothstep(-.02,.2,d); }
  // 뗏목 가장자리에서 번지는 잔물결
  { vec2 g=vec2(raftD(vP+vec2(.02,0.))-d,raftD(vP+vec2(0.,.02))-d)/.02; float n=vn(vec3(vP*2.1,uTime*.35)); s+=g*sin(d*30.-uTime*5.5+n*7.)*.075*exp(-d*2.6)*smoothstep(0.,.05,d)*(.3+n); }
  float sig=sqrt(var*.5); vec3 N=normalize(vec3(-s.x,1.,-s.y)); float nv0=dot(N,V); vec2 vh=normalize(V.xz);
  // 화소보다 작은 물결은 시선 방향 기울기 셋으로 나눠 비춘다: 먼 바다의 길쭉한 반사
  vec3 refl=vec3(0.); float Fs=0., W=0.; float rr=clamp(sqrt(sig*1.15),.035,.62);
  for(int i=0;i<3;i++){ float k=float(i-1)*1.25; vec3 n=normalize(vec3(-s.x+vh.x*k*sig,1.,-s.y+vh.y*k*sig)); float nv=dot(n,V); float wt=(i==1?1.:.46)*clamp((nv+.04)/(V.y+.04),.06,3.); if(nv<.03){ n=normalize(n+V*(.03-nv)); nv=.03; }
    float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sig))/(1.+22.7*pow(sig,1.5)); vec3 R=reflect(-V,n); float under=smoothstep(.0,-.25,R.y); R.y=abs(R.y)+.004; vec3 c=env(normalize(R),rr*.8)*mix(1.,.35,under); refl+=c*F*wt; Fs+=F*wt; W+=wt; }
  refl/=max(W,1e-4); Fs/=max(W,1e-4);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; R=normalize(R);
  // 뗏목 반사
  float fr=smoothstep(4.2,1.1,d);
  if(fr>0.){ vec3 pr=vW-vec3(uRaft.x,0.,uRaft.y); pr.xz=vec2(uRaft.z*pr.x-uRaft.w*pr.z,uRaft.w*pr.x+uRaft.z*pr.z); vec3 rr3=vec3(uRaft.z*R.x-uRaft.w*R.z,R.y,uRaft.w*R.x+uRaft.z*R.z); vec3 lo=vec3(-1.6,uPlane.w,-1.7), hi=vec3(1.6,uPlane.w+1.85,1.7); vec3 inv=1./rr3, a=(lo-pr)*inv, b=(hi-pr)*inv; vec3 mn=min(a,b), mxx=max(a,b); float t=max(max(mn.x,mn.y),mn.z), te=min(min(mxx.x,mxx.y),mxx.z); fr*=smoothstep(-.25,.05,te-max(t,0.)); t=clamp(t,.03,8.)+.12; vec4 pq=uReflVP*vec4(vW+R*t,1.); vec2 ruv=pq.xy/pq.w*.5+.5;
    if(pq.w>0.&&all(greaterThan(ruv,vec2(0.)))&&all(lessThan(ruv,vec2(1.)))){ vec4 rf=textureLod(uRefl,ruv,uReflLod+clamp(log2(1.+rr*rr*t*130.),0.,5.)); rf.rgb=min(rf.rgb,vec3(14.)); refl=mix(refl,rf.rgb/max(rf.a,.02)*Fs,clamp(rf.a*fr,0.,1.)); } }
  // 물속에서 올라오는 빛: 깊은 청록, 물마루에서 조금 밝다
  float up=clamp(.5+vW.y*1.1,0.,1.6); vec3 E=sh(vec3(0.,1.,0.)); float shade=smoothstep(-.1,.9,d); vec3 body=E*vec3(.009,.016,.019)*(.45+up*.9)*(.25+.75*shade); body+=sh(normalize(vec3(-V.x,.3,-V.z)))*vec3(.005,.016,.017)*up*pow(clamp(1.-abs(nv0),0.,1.),2.)*shade;
  vec3 c=refl+body*(1.-Fs);
  // 등불: 물결 하나하나에 맺히는 반짝임
  { vec3 Lv=uLampW-vW; float r2=dot(Lv,Lv); vec3 L=Lv*inversesqrt(r2), H=normalize(L+V); float a=clamp(sig*1.3,.045,.4), nh=clamp(dot(N,H),0.,1.), nl=max(dot(N,L),0.), vh2=clamp(dot(V,H),0.,1.); float F=.02+.98*pow(1.-vh2,5.);
    float tt=(uPlane.w+.11-vW.y)/max(L.y,.01); float blk=smoothstep(-.02,.10,raftD(vP+L.xz*sqrt(r2)*clamp(tt/sqrt(r2),0.,1.))); blk=max(blk,step(uPlane.w+.11,vW.y)); float cone=smoothstep(.95,.80,L.y);
    c+=LAMPC*LAMPI*3.14*uFlick/r2*F*min(ggx(nh,a),90.)*.25/max(nv0,.12)*blk*cone*step(0.,nl); c+=LAMPC*vec3(.02,.05,.10)*uFlick/r2*nl*.35*blk*cone; }
  // 등대 불빛의 물길
  { vec3 Lv=uBeacon-vW; float r2=dot(Lv,Lv); vec3 L=Lv*inversesqrt(r2), H=normalize(L+V); float a=clamp(sig*1.2,.03,.4), nh=clamp(dot(N,H),0.,1.); float F=.02+.98*pow(1.-clamp(dot(V,H),0.,1.),5.); c+=vec3(1.,.78,.45)*uBeaconI/r2*F*min(ggx(nh,a),200.)*.25/max(nv0,.10); }
  // 거품: 물살이 지나간 자리에 얼룩지며 사라진다
  { float f=rp.z; if(f>.004){ vec2 wp=vP+s*.12; float n1=vn(vec3(wp*3.1,uTime*.22)),n2=vn(vec3(wp*7.3,uTime*.35+3.)),n3=vn(vec3(wp*19.,uTime*.5)); float lace=1.-min(abs(n1*.55+n2*.45-.5)*7.,1.); float n=lace*.62+n3*.38; float g1=clamp(f*1.5,0.,.95); float a=smoothstep(1.-g1,1.45-g1*.6,n+.22)*.72; a+=f*.10*n1; a*=smoothstep(-.12,.03,d); vec3 fc=(E*.62+LAMPC*LAMPI*uFlick*.35/max(dot(uLampW-vW,uLampW-vW),.2))*(.55+.6*n); c=mix(c,fc,a); } }
  // 먼 바다는 수평선 하늘빛으로 스민다
  vec3 hd=normalize(vec3(-V.x,.004,-V.z)); c=mix(c,skyTex(hd)*.8,(1.-exp(-dist*dist/3.2e6))*.75);
  o=vec4(min(c,vec3(40.)),1.); }`;

// ---------- 불꽃·유리·등대불 ----------
export const GLOW_VS = `out vec2 q; uniform vec3 uC; uniform vec2 uS; void main(){ q=position.xy; vec4 v=viewMatrix*vec4(uC,1.); v.xy+=position.xy*uS; gl_Position=projectionMatrix*v; }`;
export const FLAME_FS = COMMON + `in vec2 q; out vec4 o; void main(){ vec2 p=q; float w=vn(vec3(p.y*2.-uTime*5.,uTime*2.,3.))-.5; p.x+=w*.28*smoothstep(-.5,1.,p.y); float t=clamp((p.y+.9)/1.75,0.,1.); float r=.42*sqrt(t)*pow(1.-t,.75)*1.9; float b=smoothstep(r,r*.45,abs(p.x))*step(-.9,p.y)*step(p.y,.85); float core=exp(-pow(length(p*vec2(3.2,1.6)+vec2(0.,.35)),2.)); float halo=exp(-dot(q,q)*5.)*(1.-smoothstep(.75,1.,length(q)));
  vec3 c=vec3(1.,.40,.09)*b*34.*(.5+t)+vec3(1.,.72,.34)*core*b*55.+vec3(1.,.42,.12)*halo*1.1; o=vec4(c*uFlick,0.); }`;
export const BEACON_FS = COMMON + `in vec2 q; out vec4 o; uniform float uBeam; void main(){ float r=length(q); float d=smoothstep(.17,.10,r), g=exp(-r*r*16.)*.9+exp(-r*5.)*.20; g*=1.-smoothstep(.7,1.,r); o=vec4(vec3(1.,.78,.45)*(d*(26.+60.*uBeam)+g*(.8+3.2*uBeam)),0.); }`;
export const GLASS_FS = COMMON + `in vec2 vUv; in vec3 vW,vL,vN; in vec4 vBake; in vec3 vLampB; out vec4 o; void main(){ vec3 V=normalize(cameraPosition-vW), N=normalize(vN); if(dot(N,V)<0.) N=-N; float nv=max(dot(N,V),.02), F=.04+.96*pow(1.-nv,5.); vec3 c=env(reflect(-V,N),.12)*F*.8; c+=vec3(1.,.45,.13)*uFlick*(.10+.55*pow(1.-nv,2.)); o=vec4(c,F*.6); }`;

// ---------- 후처리 ----------
export const DOWN_FS = `precision highp float; in vec2 q; out vec4 o; uniform sampler2D tex; uniform vec2 px; uniform float first; vec3 g(float x,float y){ vec3 c=texture(tex,q+vec2(x,y)*px).rgb; if(first>.5){ c=min(c,vec3(30.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.9,2.6,l*.518)*.96+.04; c/=1.+l*.03; } return c; }
void main(){ vec3 a=g(-2.,2.),b=g(0.,2.),c=g(2.,2.),d=g(-2.,0.),e=g(0.,0.),f=g(2.,0.),h=g(-2.,-2.),i=g(0.,-2.),j=g(2.,-2.),k=g(-1.,1.),l=g(1.,1.),m=g(-1.,-1.),n=g(1.,-1.); o=vec4(e*.125+(a+c+h+j)*.03125+(b+d+f+i)*.0625+(k+l+m+n)*.125,1.); }`;
export const UP_FS = `precision highp float; in vec2 q; out vec4 o; uniform sampler2D tex; uniform vec2 px; uniform float k; void main(){ vec3 c=texture(tex,q).rgb*4.; c+=(texture(tex,q+vec2(px.x,0.)).rgb+texture(tex,q-vec2(px.x,0.)).rgb+texture(tex,q+vec2(0.,px.y)).rgb+texture(tex,q-vec2(0.,px.y)).rgb)*2.; c+=texture(tex,q+px).rgb+texture(tex,q-px).rgb+texture(tex,q+vec2(px.x,-px.y)).rgb+texture(tex,q+vec2(-px.x,px.y)).rgb; o=vec4(c/16.*k,1.); }`;
export const FINAL_FS = `precision highp float; in vec2 q; out vec4 o; uniform sampler2D tex,bloom,lut; uniform float uTime,uAspect; uniform vec2 uRes;
vec3 agx(vec3 c){ vec3 t=clamp((log2(max(c,vec3(1e-7))/.18)+10.)/16.5,0.,1.); float b=t.b*31., b0=floor(b); vec2 uv=vec2((t.r*31.+.5)/1024.,(t.g*31.+.5)/32.); return mix(texture(lut,uv+vec2(b0/32.,0.)).rgb,texture(lut,uv+vec2(min(b0+1.,31.)/32.,0.)).rgb,b-b0); }
float h(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
void main(){ vec3 c=texture(tex,q).rgb+texture(bloom,q).rgb; c=agx(c*.51763); vec2 p=q*2.-1.; c*=1.-.20*pow(dot(p,p),1.3)*.8;
  float g=h(q*uRes+fract(uTime*7.13)*191.)+h(q*uRes*.5+fract(uTime*3.7)*77.)-1.; c+=g*.016*(1.1-c); o=vec4(c,1.); }`;

// ---------- 물살 시뮬레이션: r 높이, g 앞 높이, b 거품 ----------
export const RIP_FS = `precision highp float; precision highp sampler2D; in vec2 q; out vec4 o; uniform sampler2D tex; uniform vec2 uShift; uniform vec4 uC; uniform vec4 uR0,uR1; uniform vec4 uSpl; uniform float uN;
float sd(vec2 p,vec4 r){ vec2 a=p-r.xy; a=vec2(r.z*a.x-r.w*a.y,r.w*a.x+r.z*a.y); vec2 b=abs(a)-vec2(1.42,1.50); return length(max(b,0.))+min(max(b.x,b.y),0.); }
float cov(vec2 p,vec4 r){ return 1.-smoothstep(-.12,.10,sd(p,r)); }
void main(){ vec2 u=q+uShift, e=vec2(1./uN,0.); vec4 c=texture(tex,u), a=texture(tex,u+e), b=texture(tex,u-e), d=texture(tex,u+e.yx), f=texture(tex,u-e.yx); float av=(a.x+b.x+d.x+f.x)*.25; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))){ c=vec4(0.); av=0.; }
  vec2 p=uC.xy+(q-.5)*uC.z; float h=c.x+(c.x-c.y)*.988+(av-c.x)*4.*uC.w; h=mix(h,av,.018)*.9985; float dc=cov(p,uR1)-cov(p,uR0); h+=dc*.030; vec2 sp=p-uSpl.xy; float g=exp(-dot(sp,sp)/.030); h-=g*uSpl.z; 
  float fo=mix(c.z,(a.z+b.z+d.z+f.z)*.25,.10)*.991; fo+=abs(dc)*.27+g*uSpl.w+max(abs(av-c.x)-.006,0.)*2.; vec2 ed=smoothstep(vec2(.5),vec2(.44),abs(q-.5)); o=vec4(clamp(h,-.25,.25)*ed.x*ed.y,c.x*ed.x*ed.y,clamp(fo,0.,1.2)*ed.x*ed.y,1.); }`;

// ---------- 주인공과 노 (구운 빛 없이 그때그때 비춘다) ----------
export const DYN_VS = `#include <common>
#include <skinning_pars_vertex>
in vec4 nor; out vec2 vUv; out vec3 vW,vN,vL; out float vAo; uniform mat3 uNM; uniform mat4 uRaftM;
void main(){ vec3 objectNormal=nor.xyz; vec3 transformed=position;
#ifdef USE_SKINNING
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <skinning_vertex>
#endif
 vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vL=(uRaftM*w).xyz; vN=uNM*objectNormal; vUv=uv; vAo=nor.w; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const DYN_FS = COMMON + `in vec2 vUv; in vec3 vW,vN,vL; in float vAo; out vec4 o; uniform sampler2D uD,uN; uniform vec3 uTint; uniform float uNs,uRough,uClip;
void main(){ if(vW.y<uClip) discard; float dist=length(cameraPosition-vW); vec3 V=(cameraPosition-vW)/dist, Ng=normalize(vN); if(!gl_FrontFacing) Ng=-Ng; vec4 tx=texture(uD,vUv); vec3 alb=tx.rgb*uTint, N=Ng; float A=1.;
#ifdef CUT
  A=clamp((tx.a-.42)/max(fwidth(tx.a),.0001)+.5,0.,1.); if(A<.02) discard;
#endif
#ifdef NMAP
  { vec3 tn=texture(uN,vUv).xyz*2.-1.; tn.xy*=uNs; vec3 dp1=dFdx(vW),dp2=dFdy(vW); vec2 du1=dFdx(vUv),du2=dFdy(vUv); vec3 p2=cross(dp2,Ng),p1=cross(Ng,dp1); vec3 T=p2*du1.x+p1*du2.x,B=-(p2*du1.y+p1*du2.y); float im=max(dot(T,T),dot(B,B)); if(im>0.){ im=inversesqrt(im); N=normalize(T*im*tn.x+B*im*tn.y+Ng*max(tn.z,.05)); } }
#endif
  float rough=uRough, ao=vAo*vAo*.35+vAo*.65, nv=clamp(dot(N,V),.02,1.);
#ifdef WOODY
  float wt=smoothstep(.12,-.02,vL.y); alb*=mix(1.,.42,wt); rough=mix(rough,.2,wt);
#endif
  // 갑판에 가까울수록 하늘이 덜 보인다
  float low=mix(.72,1.,smoothstep(.0,.9,vL.y)); vec3 dif=sh(N)*ao*low; vec3 Ld=uLampW-vW; float r2=max(dot(Ld,Ld),.004); vec3 L=Ld*inversesqrt(r2); float nl=dot(N,L); vec3 lc=LAMPC*LAMPI*1.25*uFlick/r2*mix(ao,1.,.5);
  // 등잔 바닥이 아래쪽 빛을 가린다
  lc*=smoothstep(.96,.80,L.y);
#ifdef SKIN
  // 살갗: 빛이 스며 경계가 붉고 부드럽다
  vec3 wr=clamp((vec3(nl)+vec3(.30,.18,.13))/vec3(1.30,1.18,1.13),0.,1.); dif+=lc*wr*wr*vec3(.84,.98,1.12)+sh(normalize(N+V*-.6))*ao*vec3(.10,.035,.02); 
#else
  dif+=lc*clamp((nl+.08)/1.08,0.,1.);
#endif
#ifdef CLOTH
  dif+=(sh(-N)*.10+lc*clamp(-nl,0.,1.)*.12)*ao; 
#endif
  vec3 f0=vec3(.04), R=reflect(-V,N); float al=rough*rough, so=clamp(pow(nv+ao,exp2(-16.*al-1.))-1.+ao,0.,1.)*ao; vec3 sp=env(normalize(R+vec3(0.,.02,0.)),rough)*envBRDF(f0,rough,nv)*so*mix(.4,1.,smoothstep(-.3,.2,R.y));
  if(nl>0.){ vec3 H=normalize(L+V); float nh=clamp(dot(N,H),0.,1.),vh=clamp(dot(V,H),0.,1.),k=al*.5; sp+=lc*3.14159*(f0+(1.-f0)*pow(1.-vh,5.))*min(ggx(nh,al),40.)*nl*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }
#ifdef CLOTH
  sp*=.55; sp+=sh(N)*ao*alb*pow(1.-nv,3.)*.5;
#endif
  o=vec4(min(alb*dif+sp,vec3(40.)),A); }`;
