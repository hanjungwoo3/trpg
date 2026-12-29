/** 몬스터 그림을 그리는 레이마칭 셰이더. 모델(monsters.js)은 R에 도형을 더하는 GLSL 조각이다. */

// 모델을 짧게 쓰기 위한 변환: 정수는 실수로, #rrggbb는 선형 색으로 바꾼다.
const toGlsl = body => body
  .replace(/#([0-9a-f]{6})/gi, (_, hex) => `vec3(${[0, 2, 4].map(i => ((parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2).toFixed(4)).join(',')})`)
  .replace(/(?<![\w.[])(\d+)(?![\w.])/g, '$1.0')

export const fragmentShader = ({ body, yaw = -0.35, pitch = 0.12, zoom = 1.28, y = 0, shadow = 0.8 }) => `#version 300 es
precision highp float;
uniform vec2 size; out vec4 color;
// 재질 m: 0 무광, 1 금속, 2 광택, 3 발광, 4 젤리
struct R { float d; vec3 c; float m; };

float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return noise(p)*.55+noise(p*2.1)*.3+noise(p*4.3)*.15; }
vec3 rx(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(p.x,c*p.y+s*p.z,c*p.z-s*p.y); }
vec3 ry(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x); }
vec3 rz(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x+s*p.y,c*p.y-s*p.x,p.z); }

// 도형: S 구, E 타원체, L 굵기가 변하는 막대, X 둥근 상자, Y 세로 원기둥, T 고리, W 얇은 판(다각형)
float S(vec3 p,float r){ return length(p)-r; }
float E(vec3 p,vec3 r){ float a=length(p/r),b=length(p/(r*r)); return a*(a-1.)/max(b,1e-4); }
float L(vec3 p,vec3 a,vec3 b,float ra,float rb){ vec3 q=p-a,e=b-a; float h=clamp(dot(q,e)/dot(e,e),0.,1.); return length(q-e*h)-mix(ra,rb,h); }
float X(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float Y(vec3 p,float h,float r,float e){ vec2 d=vec2(length(p.xz)-r,abs(p.y)-h)+e; return min(max(d.x,d.y),0.)+length(max(d,0.))-e; }
float T(vec3 p,float a,float b){ return length(vec2(length(p.xz)-a,p.y))-b; }
float W(vec3 p,vec2 v[7],float h){ float d=dot(p.xy-v[0],p.xy-v[0]),s=1.;
  for(int i=0,j=6;i<7;j=i,i++){ vec2 e=v[j]-v[i],w=p.xy-v[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); d=min(d,dot(b,b));
    bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s=-s; }
  vec2 k=vec2(s*sqrt(d),abs(p.z)-h); return min(max(k.x,k.y),0.)+length(max(k,0.))-.008; }

// 합치기: A 그대로, B 부드럽게(k), K 파내기
void A(inout R r,float d,vec3 c,float m){ if(d<r.d) r=R(d,c,m); }
void B(inout R r,float d,vec3 c,float m,float k){ float h=clamp(.5+.5*(r.d-d)/k,0.,1.); r.d=mix(r.d,d,h)-k*h*(1.-h); r.c=mix(r.c,c,h); if(h>.5) r.m=m; }
void K(inout R r,float d,vec3 c){ if(-d>r.d) r=R(-d,c,0.); }
/** 눈알과 눈꺼풀. lid는 덮는 높이(1이면 뜬 눈, -1이면 감은 눈), tilt가 크면 화난 눈. */
void eye(inout R r,vec3 p,vec3 o,float s,vec3 look,vec3 iris,float lid,vec3 skin,float tilt){
  vec3 q=p-o; float d=length(q),a=dot(q/d,normalize(look));
  vec3 c=a>.93?vec3(.008):a>.8?iris*(.6+.8*smoothstep(.93,.8,a)):vec3(.9,.88,.82);
  if(dot(q/d,normalize(look+vec3(-.32,.38,0)))>.985) c=vec3(3.);
  A(r,d-s,c,2.); A(r,max(d-s*1.13,-(q.y-tilt*q.x-lid*s)),skin,0.); }

R map(vec3 p){ R r=R(1e3,vec3(0),0.); vec3 q=vec3(abs(p.x),p.yz);
${toGlsl(body)}
  return r; }

vec3 normalAt(vec3 p){ vec2 e=vec2(1,-1)*.0018; return normalize(e.xyy*map(p+e.xyy).d+e.yyx*map(p+e.yyx).d+e.yxy*map(p+e.yxy).d+e.xxx*map(p+e.xxx).d); }
float shade(vec3 p,vec3 l){ float s=1.,t=.03; for(int i=0;i<36;i++){ float h=map(p+l*t).d; s=min(s,9.*h/t); t+=clamp(h,.02,.15); if(s<.01||t>3.) break; } return clamp(s,0.,1.); }

void main(){
  vec2 u=(2.*gl_FragCoord.xy-size)/size.y*${zoom.toFixed(3)};
  float cy=cos(${yaw.toFixed(3)}),sy=sin(${yaw.toFixed(3)}),cp=cos(${pitch.toFixed(3)}),sp=sin(${pitch.toFixed(3)});
  vec3 f=-vec3(sy*cp,sp,cy*cp),right=vec3(cy,0,-sy),up=cross(right,f);
  vec3 target=vec3(0,${y.toFixed(3)},0),ro=target-f*9.,rd=normalize(f*9.+right*u.x+up*u.y);
  float t=6.5; R r; bool hit=false;
  for(int i=0;i<220;i++){ r=map(ro+rd*t); if(r.d<.0008*1.){hit=true;break;} t+=r.d*.65; if(t>12.) break; }
  if(!hit){ // 바닥 그림자만 반투명으로 남긴다.
    float g=(-1.02-ro.y)/rd.y; vec3 s=ro+rd*g; float a=rd.y<0.?smoothstep(1.,.15,length(s.xz/vec2(${shadow.toFixed(2)}*1.25,.75)))*.55:0.;
    color=vec4(0,0,0,a); return; }
  vec3 p=ro+rd*t,n=normalAt(p),v=-rd;
  float ao=0.,w=1.; for(int i=1;i<6;i++){ float h=.045*float(i); ao+=(h-map(p+n*h).d)*w; w*=.75; } ao=clamp(1.-2.6*ao,0.,1.);
  float edge=clamp((map(p-n*.03).d+.03)/.03,0.,1.); // 모서리는 밝게 닳은 듯이 칠한다.
  vec3 key=normalize(right*-.55+vec3(0,.8,0)-f*.65),back=normalize(right*.8+vec3(0,.45,0)+f*.6);
  float ndv=max(dot(n,v),0.),dif=max(dot(n,key),0.)*shade(p+n*.004,key);
  float paint=fbm(p*5.+2.); vec3 c=r.c*(.72+.56*paint);
  bool metal=r.m==1.,gloss=r.m==2.,gel=r.m==4.;
  c=mix(c,c*1.7+.03,edge*(metal?.75:.35)); c*=mix(.72,1.05,smoothstep(-1.,.5,p.y));
  vec3 light=vec3(2.7,2.45,2.1)*dif+vec3(.5,.6,.85)*(.5+.5*n.y)*ao+vec3(.5,.33,.2)*(.5-.5*n.y)*ao*.7;
  vec3 col=c*light*(metal?.7:1.);
  vec3 h=normalize(key+v); float ndh=max(dot(n,h),0.);
  float power=metal?38.:gloss||gel?110.:12.,amount=metal?1.1:gloss||gel?1.6:.12;
  col+=pow(ndh,power)*amount*dif*(metal?c*1.5+.25:vec3(1));
  if(metal){ vec3 e=reflect(rd,n); col+=(c+.05)*mix(vec3(.1,.08,.08),vec3(.9,1.,1.2),smoothstep(-.2,.7,e.y))*ao*.75; }
  if(gel){ col=mix(col,c*1.9,.35)+c*pow(1.-ndv,2.)*1.3; vec3 b=p*7.; float o=length(fract(b)-.5); if(hash(floor(b)+3.)>.72) col+=c*smoothstep(.3,.22,o)*.35; }
  float rim=pow(1.-ndv,3.)*max(dot(n,back)*.7+.3,0.); col+=rim*vec3(.75,.85,1.15)*ao*(metal?.9:.65);
  if(r.m==3.) col=r.c*(1.5+1.1*ndv);
  col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  color=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1); }`
