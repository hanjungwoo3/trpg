/**
 * 사건(master.json의 events)의 3D 모델. 좌표와 도형은 monsters.js와 같다.
 * 몬스터와 닮은 인물은 monsters.js의 몸을 가져와 소품을 바꾼다.
 */
import { MONSTERS } from './monsters.js'

/** 다른 모델을 o로 옮기고 s배로 줄여 넣는다. */
const place = (body, o, s) => `{ R big=r; r=R(1e3,vec3(0),0); vec3 at=(p-vec3(${o}))/${s}; { vec3 p=at,q=vec3(abs(at.x),at.yz); ${body} } r.d*=${s}; if(big.d<r.d) r=big; }`
/** 이 글자들이 들어 있는 줄을 뺀 몬스터의 몸. */
const without = (id, ...marks) => MONSTERS[id].body.split('\n').filter(line => !marks.some(mark => line.includes(mark))).join('\n')
/** 까만 단추 눈 한 쌍. */
const eyes = (x, y, z, s) => `A(r,S(q-vec3(${x},${y},${z}),${s}),#1a1014,2); for(float i=-1;i<2;i+=2) A(r,S(p-vec3(i*${x}-${s}*.35,${y}+${s}*.4,${z}+${s}*.75),${s}*.3),#ffffff,3);`
/** 웃는 입. up이 false면 우는 입이다. */
const mouth = (y, z, w, up = true) => `A(r,max(length(vec2(length(p.xy-vec2(0,(${y})))-${w},p.z-(${z})))-.022,${up ? '' : '-'}(p.y-(${y}))),#3a1418,0);`
const blush = (x, y, z) => `r.c=mix(r.c,#ff7f8f,smoothstep(.12,.04,length(q-vec3(${x},${y},${z})))*.75);`
const gear = (o, turn, radius, color) => `{ vec3 g=${turn.replace('p', `(p-vec3(${o}))`)}; float a=atan(g.x,g.z),l=length(g.xz);
  float d=max(abs(g.y)-.07,l-${radius}-.05*smoothstep(-.35,.35,sin(a*10))); d=max(d,-(l-${radius}*.38)); d=max(d,-(abs(l-${radius}*.68)-.03+.0)*1.0-step(.5,abs(g.y)*10)*0); A(r,d*.8,${color},1); A(r,T(g,${radius}*.45,.05),${color},1); }`
const candle = (o, h) => `{ vec3 c=p-vec3(${o}); A(r,Y(c-vec3(0,${h}*.5,0),${h}*.5,.05,.015),#f6ead0,0); A(r,L(c,vec3(0,${h}+.05,0),vec3(0,${h}+.17,0),.042,.006),#ffb52e,3); }`
const gem = (o, s, color) => `{ vec3 g=ry(p-vec3(${o}),.5); A(r,(max(dot(abs(g),normalize(vec3(1,.75,1)))-${s},abs(g.y)-${s}*1.1))*.8,${color},3); }`
const pillow = (o, turn, color) => `{ vec3 b=ry(p-vec3(${o}),${turn}); float e=X(b,vec3(.36,.17-.13*pow(clamp(max(abs(b.x)/.36,abs(b.z)/.27),0,1),3),.27),.05); A(r,e*.7,${color},0); }`

export const EVENTS = {
  postmouse: { yaw: -0.3, zoom: 1.28, shadow: 1, body: `${without('mouse', 'vec3 c=ry', 'cy=#c97f10')}
    A(r,Y(p-vec3(0,.54,.02),.12,.33,.05),#2d56b0,0); A(r,Y(p-vec3(0,.45,.02),.035,.345,.02),#1b2f66,0); A(r,E(p-vec3(0,.43,.34),vec3(.28,.035,.2)),#1b2f66,2); A(r,S(p-vec3(0,.56,.36),.06),#ffc93a,1);
    vec3 l=rx(p-vec3(0,-.42,.56),-.15); A(r,X(l,vec3(.32,.2,.03),.01),#fff6e0,0); A(r,max(abs(abs(l.x)*.6+l.y-.03)-.012,X(l,vec3(.31,.19,.036),.005)),#b99a6a,0); A(r,S(l-vec3(0,.0,.02),.055),#d8323c,2);
    for(float i=0;i<9;i++){ vec3 o=vec3(-.95+i*.235,-.95+.05*sin(i*4),.35+.3*sin(i*2.3)); vec3 e=rx(ry(p-o,i*1.3),.25*sin(i*3)); A(r,X(e,vec3(.17,.022,.11),.008),mix(#fff6e0,#ffd9d9,step(.3,sin(i*5))),0); A(r,S(e-vec3(0,.02,0),.035),#d8323c,2); }
    A(r,E(p-vec3(-.2,.03,.5),vec3(.035,.06,.03)),#7fd4ff,4);` },
  cakeghost: { yaw: -0.2, zoom: 1.3, shadow: 1, body: `${place(MONSTERS.ghost.body, '-.42,.12,-.25', 0.82)}
    vec3 k=p-vec3(.42,0,.3);
    A(r,Y(k-vec3(0,-.96,0),.03,.62,.02),#d9e2ec,2); A(r,Y(k-vec3(0,-.77,0),.17,.52,.04),#ffd0dc,0); A(r,Y(k-vec3(0,-.44,0),.16,.38,.04),#fff1d6,0); A(r,Y(k-vec3(0,-.14,0),.14,.24,.04),#ffb3c8,0);
    for(float i=0;i<3;i++){ float R1=.52-i*.14; float a=atan(k.x,k.z); B(r,T(k-vec3(0,-.61+i*.31,0),R1-.02,.05+.018*sin(a*12)),#fffaf0,0,.02); }
    for(float i=0;i<8;i++){ float a=i*.785; A(r,S(k-vec3(cos(a)*.44,-.57,sin(a)*.44),.055),#e0263c,2); }
    ${candle('.42,.0,.3', 0.2)} ${candle('.28,-.26,.52', 0.18)} ${candle('.58,-.26,.5', 0.18)}` },
  balloon: { yaw: -0.3, zoom: 1.3, y: 0, shadow: .45, body: `
    B(r,E(p-vec3(0,.3,0),vec3(.56,.58,.5)),#e8442e,2,.05); B(r,E(p-vec3(0,.2,.45),vec3(.27,.19,.2)),#ff8a5c,2,.08); B(r,E(p-vec3(0,.05,.18),vec3(.36,.32,.36)),#ffc46b,2,.05);
    A(r,S(q-vec3(.1,.25,.64),.03),#7a1712,0); A(r,L(q,vec3(.24,.78,.02),vec3(.36,1.02,-.04),.09,.03),#ffd24a,2);
    A(r,W(rx(ry(q-vec3(.45,.3,-.18),-.35),.1),vec2[7](vec2(0,-.2),vec2(0,.12),vec2(.25,.42),vec2(.58,.4),vec2(.5,.12),vec2(.42,-.04),vec2(.2,-.12)),.04),#ff8a5c,2);
    eye(r,q,vec3(.22,.45,.36),.125,vec3(-.4,-.1,1),#3a7a2a,.25,#c9301f,-.5); ${mouth('.05', '.6', '.08', false)}
    for(float i=0;i<4;i++) A(r,L(p,vec3(0,.88-i*.14,-.1-i*.12),vec3(0,.98-i*.15,-.18-i*.13),.07,.02),#ffd24a,2);
    A(r,L(p,vec3(0,-.27,0),vec3(0,-.37,0),.03,.08),#b52a1a,2);
    float z=p.y; A(r,(length(vec2(p.x-.09*sin(z*7),p.z-.05*cos(z*6)))-.018)*.7+step(-.35,z)*.2+max(-.98-z,0),#fff0d0,0);` },
  springbox: { yaw: -0.25, zoom: 1.3, shadow: 1.1, body: `
    ${gear('-.5,-.72,.1', 'rx(p,1.2)', 0.36, '#c98a2e')} ${gear('.5,-.68,.0', 'rz(rx(p,1.3),.3)', 0.4, '#8d95a5')} ${gear('0,-.88,.45', 'rx(p,.15)', 0.34, '#b5642a')}
    ${gear('-.08,-.3,-.05', 'rx(p,1.45)', 0.42, '#e0aa3c')} ${gear('.5,-.1,-.2', 'rz(rx(p,1.4),-.3)', 0.24, '#b5642a')} ${gear('-.55,-.15,-.2', 'rx(p,1.5)', 0.22, '#8d95a5')}
    vec3 s=rz(p-vec3(.05,.45,.0),-.15); float a=atan(s.x,s.z)/6.2832; float y=s.y-a*.15; float n=clamp(floor(y/.15+.5),-2,2); A(r,length(vec2(length(s.xz)-.19,y-n*.15))*.8-.03,#dfe6f2,1);
    A(r,S(s-vec3(0,.5,0),.13),#ffd24a,1); vec3 k=p-vec3(-.72,-.6,.5); A(r,L(k,vec3(0,-.35,0),vec3(0,.05,0),.04,.04),#e0aa3c,1); A(r,T(rx(k-vec3(-.11,.17,0),1.57),.1,.035),#e0aa3c,1); A(r,T(rx(k-vec3(.11,.17,0),1.57),.1,.035),#e0aa3c,1);` },
  choirbats: { yaw: -0.1, zoom: 1.42, y: .05, shadow: 1, body: `${place(MONSTERS.bat.body, '0,.5,-.25', 0.62)} ${place(MONSTERS.bat.body, '-.66,-.32,.05', 0.56)} ${place(MONSTERS.bat.body, '.66,-.32,.05', 0.56)}
    for(float i=0;i<4;i++){ vec3 n=rz(p-vec3(-.95+i*.62,.45+.35*sin(i*2.2+.6),.3),-.15); A(r,E(rz(n,.4),vec3(.075,.055,.05)),#ffd24a,3); A(r,L(n,vec3(.065,0,0),vec3(.065,.25,0),.014,.014),#ffd24a,3); A(r,L(n,vec3(.065,.25,0),vec3(.16,.17,0),.022,.012),#ffd24a,3); }
    A(r,L(p,vec3(0,-1,.25),vec3(0,-.5,.25),.03,.025),#6b4322,0); A(r,Y(p-vec3(0,-.98,.25),.025,.2,.01),#6b4322,0); vec3 m=rx(p-vec3(0,-.42,.3),.5); A(r,X(m,vec3(.26,.17,.02),.01),#8a5a30,0); A(r,X(m-vec3(0,.01,.03),vec3(.21,.14,.01),.005),#fff6e0,0);` },
  pillowfort: { yaw: -0.3, zoom: 1.32, shadow: 1.2, body: `
    ${pillow('-.62,-.84,.05', 0.1, '#f2a7b8')} ${pillow('.08,-.84,.2', -0.1, '#9cc7ee')} ${pillow('.72,-.84,-.05', 0.2, '#ffe09a')} ${pillow('-.3,-.54,.05', -0.15, '#b9e0a5')} ${pillow('.42,-.54,.05', 0.15, '#d3b2ec')} ${pillow('.05,-.25,.03', 0.05, '#fff1dc')}
    vec3 b=ry(p-vec3(.05,.14,.0),.15); A(r,X(b,vec3(.27,.2,.2),.03),#8a4a24,2); A(r,X(b-vec3(0,.19,0),vec3(.3,.035,.23),.015),#c9973a,1); A(r,X(b-vec3(0,-.18,0),vec3(.3,.035,.23),.015),#c9973a,1);
    A(r,S(b-vec3(0,0,.2),.06),#ffd24a,1); A(r,L(b,vec3(.27,0,0),vec3(.42,0,0),.025,.025),#c9973a,1); A(r,L(b,vec3(.42,0,0),vec3(.42,.16,0),.025,.025),#c9973a,1); A(r,S(b-vec3(.42,.2,0),.05),#d8323c,2);
    vec3 d=b-vec3(0,.23,0); A(r,L(d,vec3(0,0,0),vec3(0,.28,0),.07,.05),#ffc4d4,0); A(r,S(d-vec3(0,.36,0),.09),#ffe2cc,0); A(r,E(d-vec3(0,.12,0),vec3(.2,.05,.2)),#ffc4d4,0);
    A(r,L(p,vec3(-.85,-.7,-.2),vec3(-.78,.55,-.2),.025,.02),#8a5a30,0); A(r,X(rz(p-vec3(-.58,.4,-.2),.05*sin(p.x*9)),vec3(.2,.12,.012),.005),#e8442e,0);` },
  mole: { yaw: -0.25, zoom: 1.24, shadow: 1, body: `vec3 fur=#5b4a52;
    B(r,E(p-vec3(0,-.45,0),vec3(.5,.55,.44)),fur,0,.05); B(r,E(p-vec3(0,.18,.04),vec3(.42,.38,.4)),fur,0,.12); B(r,E(p-vec3(0,.08,.4),vec3(.2,.15,.24)),#8b737a,0,.1); r.d-=.018*noise(p*vec3(26,10,26));
    A(r,S(p-vec3(0,.13,.64),.095),#ff8d9c,2); ${eyes('.17', '.26', '.38', '.06')}
    A(r,T(rx(q-vec3(.18,.26,.45),1.57),.135,.022),#ffd24a,1); A(r,L(q,vec3(0,.3,.5),vec3(.06,.28,.48),.018,.018),#ffd24a,1); A(r,X(q-vec3(.035,-.09,.5),vec3(.032,.06,.02),.01),#fff8e6,2);
    A(r,E(q-vec3(.24,-.94,.2),vec3(.15,.07,.22)),#ff9fa8,0); B(r,L(q,vec3(.42,-.25,.1),vec3(.42,-.4,.45),.12,.1),fur,0,.05);
    A(r,E(q-vec3(.42,-.4,.54),vec3(.12,.09,.09)),#ff9fa8,0); for(float i=-1;i<2;i++) A(r,L(q,vec3(.42+i*.07,-.4,.6),vec3(.41+i*.08,-.45,.74),.03,.008),#fff0d8,2);
    vec3 m=rx(p-vec3(0,-.45,.6),-.35); A(r,X(m-vec3(0,0,.02*sin(m.x*9)),vec3(.38,.26,.012),.005),mix(#e8d09a,#a5533a,smoothstep(.02,.0,min(abs(abs(m.x)-.17),abs(m.y-.05*sin(m.x*14))))*step(abs(m.x),.3)*step(abs(m.y),.2)),0);
    vec3 h=p-vec3(0,.5,0); A(r,max(E(h,vec3(.36,.24,.36)),-h.y-.02),#e0a02a,1); A(r,Y(h,.02,.42,.015),#c4841c,1); A(r,Y(rx(h-vec3(0,.12,.31),1.2),.05,.08,.02),#fff2b0,3);` },
  wallpaper: { yaw: -0.42, zoom: 1.34, shadow: 1.15, body: `vec3 b=p-vec3(0,-.2,0);
    A(r,X(b,vec3(.66,.72,.5),.06),mix(#ffd7df,#ff9fb4,smoothstep(-.1,.1,sin((abs(b.z)>.49?b.x:b.z)*20))),0); A(r,X(b-vec3(0,-.66,0),vec3(.69,.1,.53),.02),#a8703c,0); A(r,X(b-vec3(0,.7,0),vec3(.72,.07,.56),.03),#fff3dc,0);
    A(r,Y(rz(p-vec3(.55,.62,-.1),.2),.12,.13,.02),#b5583a,0); ${eyes('.24', '.05', '.49', '.085')} ${mouth('-.1', '.5', '.13')} ${blush('.4', '-.08', '.5')}
    A(r,X(b-vec3(0,-.5,.5),vec3(.17,.2,.03),.02),#8a5a30,0); A(r,S(b-vec3(.1,-.5,.55),.035),#ffd24a,1);
    vec3 t=p-vec3(.66,-.45,.0); A(r,L(t,vec3(0,0,0),vec3(.24,.02,.05),.04,.035),#ffd24a,1); A(r,L(t,vec3(.24,.02,.05),vec3(.34,.24,.05),.035,.03),#ffd24a,1); A(r,S(t-vec3(.35,.33,.05),.11),#ffd24a,1);
    for(float i=0;i<3;i++) A(r,E(p-vec3(-.45+i*.35,.44-.05*i,.51),vec3(.035,.08+.03*sin(i*3),.02)),#fff3dc,4);` },
  doorkid: { yaw: -0.3, zoom: 1.28, shadow: .9, body: `vec3 b=p-vec3(0,-.05,0);
    float arch=max(X(b,vec3(.62,.95,.16),.04),b.y>.35?length(vec2(b.x,b.y-.35))-.62:-1); A(r,arch,mix(#9a94a0,#6e6876,smoothstep(.03,.0,abs(fract(b.y*4+.5)-.5)*.25)),0);
    float leaf=max(X(b-vec3(0,-.05,.1),vec3(.46,.88,.14),.03),b.y>.33?length(vec2(b.x,b.y-.33))-.46:-1); A(r,leaf,mix(#9c5a28,#4f2a10,smoothstep(.025,.008,abs(fract(b.x*4.4)-.5)*.23)),0);
    A(r,X(b-vec3(0,-.72,.25),vec3(.45,.05,.02),.01),#4a4f5c,1); eye(r,q,vec3(.18,.28,.26),.13,vec3(-.1,0,1),#2f7d3a,.7,#7d4520,-.1);
    A(r,L(q,vec3(.09,.5,.27),vec3(.27,.53,.27),.03,.02),#3d2010,0); K(r,E(p-vec3(0,-.13,.3),vec3(.24,.15,.16)),#4a1018); A(r,E(p-vec3(0,-.22,.22),vec3(.14,.05,.09)),#ff7080,2); A(r,X(p-vec3(0,-.03,.25),vec3(.12,.035,.02),.01),#fff8e6,2);
    A(r,S(p-vec3(.33,-.32,.32),.075),#ffd24a,1); A(r,Y(rx(p-vec3(.33,-.32,.25),1.57),.02,.09,.01),#c9973a,1); A(r,X(p-vec3(0,-.98,.1),vec3(.72,.05,.34),.02),#7a7482,0);
    vec3 h=p-vec3(0,.98,.12); A(r,Y(h,.06,.2,.02),#ffc93a,1); for(float i=0;i<5;i++){ float a=i*1.257; A(r,L(h,vec3(cos(a)*.17,.05,sin(a)*.17),vec3(cos(a)*.21,.2,sin(a)*.21),.05,.015),#ffc93a,1); }` },
  altar: { yaw: -0.35, pitch: 0.22, zoom: 1.36, shadow: 1.2, body: `vec3 st=mix(#8f8a96,#6a6673,noise(p*6));
    A(r,X(p-vec3(0,-.92,0),vec3(.95,.09,.62),.03),st,0); A(r,X(p-vec3(0,-.75,0),vec3(.76,.09,.48),.03),st,0); A(r,X(p-vec3(0,-.4,0),vec3(.48,.3,.3),.03),st,0); A(r,L(q,vec3(.47,-.65,.24),vec3(.47,-.15,.24),.09,.08),#a49eac,0);
    A(r,X(p-vec3(0,-.06,0),vec3(.72,.08,.44),.03),#a49eac,0); float c=X(p-vec3(0,-.24,.44),vec3(.24,.25+.05*cos(p.x*12),.02),.01); A(r,max(c,-p.y-.55-.12*abs(p.x)*2),mix(#8c2036,#ffc93a,smoothstep(.03,.015,abs(abs(p.x)-.19))),0); A(r,X(p-vec3(0,.02,.22),vec3(.24,.02,.24),.008),#8c2036,0);
    vec3 d=p-vec3(0,.12,.05); A(r,max(abs(E(d-vec3(0,.12,0),vec3(.33,.17,.33)))-.02,d.y-.1),#e0aa3c,1); A(r,Y(d-vec3(0,-.05,0),.03,.13,.01),#e0aa3c,1); ${gem('0,.42,.05', 0.15, '#4fd8ff')}
    ${candle('-.56,.02,.12', 0.34)} ${candle('.56,.02,.12', 0.26)} ${candle('-.42,.02,.28', 0.16)}
    float w=length(p.xy-vec2(0,.45)); A(r,max(abs(length(vec2(p.x,p.y-.42))-.42)-.05,abs(p.z+.3)-.05),#a49eac,0); A(r,L(q,vec3(.42,0,-.3),vec3(.42,.42,-.3),.05,.05),#a49eac,0); for(float i=0;i<7;i++){ float a=i*.52; A(r,L(p,vec3(cos(a)*.46,.42+sin(a)*.46,-.3),vec3(cos(a)*.62,.42+sin(a)*.62,-.3),.045,.012),#e0aa3c,1); }
    r.c=mix(r.c,#cfc8bd,smoothstep(.55,.75,noise(p*9))*.45*step(r.m,.5));` },
  prisoner: { yaw: -0.25, zoom: 1.3, shadow: .95, body: `
    A(r,E(p-vec3(0,-.55,0),vec3(.27,.34,.22)),#3f8c4a,0); A(r,T(p-vec3(0,-.62,0),.25,.035),#6b4322,0); A(r,L(q,vec3(.14,-.72,.05),vec3(.2,-.82,.32),.09,.08),#5b4a35,0); A(r,E(q-vec3(.2,-.8,.4),vec3(.08,.1,.07)),#4a2f1c,0);
    B(r,E(p-vec3(0,.02,.03),vec3(.31,.3,.29)),#ffd2ac,0,.02); A(r,max(E(p-vec3(0,.08,-.02),vec3(.35,.33,.34)),-(E(p-vec3(0,-.06,.3),vec3(.29,.26,.25)))),#a5562a,0); A(r,L(p,vec3(0,.38,0),vec3(.1,.5,.02),.07,.015),#a5562a,0);
    A(r,S(q-vec3(.115,.0,.29),.045),#1a1014,2); A(r,L(q,vec3(.07,.1,.29),vec3(.17,.075,.27),.015,.012),#7a3a1a,0); ${mouth('-.17', '.29', '.05', false)} A(r,E(q-vec3(.13,-.09,.31),vec3(.028,.055,.02)),#6fd0ff,4); ${blush('.2', '-.07', '.24')}
    A(r,L(q,vec3(.24,-.42,.05),vec3(.3,-.3,.42),.07,.06),#3f8c4a,0); A(r,S(q-vec3(.3,-.26,.48),.075),#ffd2ac,0);
    A(r,Y(p-vec3(0,-.94,0),.055,.66,.02),#c9973a,1); A(r,T(p-vec3(0,.5,0),.6,.04),#c9973a,1); A(r,T(p-vec3(0,-.3,0),.6,.022),#c9973a,1);
    float a=atan(p.x,p.z),g=.5236,k=(floor(a/g)+.5)*g; vec3 u=vec3(sin(k),0,cos(k)); A(r,L(p,u*.6+vec3(0,-.9,0),u*.6+vec3(0,.5,0),.024,.024)*.8,#d8b25a,1); A(r,L(p,u*.6+vec3(0,.5,0),u*.34+vec3(0,.82,0),.024,.022)*.8,#d8b25a,1); A(r,L(p,u*.34+vec3(0,.82,0),vec3(0,.95,0),.022,.022)*.8,#d8b25a,1);
    A(r,S(p-vec3(0,.96,0),.06),#c9973a,1); A(r,T(rx(p-vec3(0,1.08,0),1.57),.08,.022),#c9973a,1);` },
  spring: { yaw: -0.25, pitch: 0.38, zoom: 1.28, shadow: 1.2, y: -.25, body: `
    for(float i=0;i<12;i++){ float a=i*.5236; vec3 o=vec3(cos(a)*.74,-.86+.03*sin(i*3),sin(a)*.6); A(r,E(ry(p-o,a),vec3(.17,.16+.03*sin(i*5),.2)),mix(#8f8a96,#6f7a6a,.5+.5*sin(i*4)),0); }
    float w=E(p-vec3(0,-.93,0),vec3(.72,.16,.58))+.014*sin(length(p.xz)*32); vec3 rb=.55+.45*cos(6.28*(length(p.xz)*1.3+vec3(0,.33,.67))); A(r,w*.7,rb*rb,4);
    for(float i=0;i<7;i++){ vec3 o=vec3(.42*sin(i*2.4),-.72+i*.13,.3*cos(i*3.1)); A(r,S(p-o,.05+.035*abs(sin(i*2))),mix(#8fe8ff,#ffb0f0,.5+.5*sin(i*2)),4); }
    ${eyes('.17', '-.78', '.27', '.055')} ${blush('.3', '-.8', '.3')}
    vec3 s=p-vec3(.72,-.1,-.4); A(r,L(s,vec3(0,-.85,0),vec3(0,.25,0),.05,.045),#7a4a22,0); vec3 b=rz(s-vec3(0,.2,.06),.08); A(r,X(b,vec3(.36,.2,.035),.015),#b07a3c,0); for(float i=0;i<2;i++) A(r,X(b-vec3(-.02,.06-i*.13,.04),vec3(.24-.06*i,.022,.01),.005),#4a2810,0);
    for(float i=0;i<5;i++) A(r,L(p,vec3(-.85+.06*i,-1,.3),vec3(-.95+.1*i,-.6+.06*sin(i*3),.3),.03,.006),#5a9c3a,0);` },
  merchant: { yaw: -0.2, zoom: 1.3, shadow: 1.2, body: `${place(MONSTERS.mushroom.body.replaceAll('#c22a22', '#7a3fb0'), '0,.2,-.3', 0.84)}
    A(r,X(p-vec3(0,-.72,.42),vec3(.86,.26,.24),.03),mix(#9c6230,#5e3514,smoothstep(.03,.01,abs(fract(p.x*3.5)-.5)*.28)),0); A(r,X(p-vec3(0,-.44,.42),vec3(.94,.04,.32),.015),#c98a4a,0);
    A(r,X(p-vec3(0,-.56,.74),vec3(.92,.1+.04*cos(p.x*20),.015),.005),mix(#e0486a,#fff0dc,step(0,sin(p.x*20))),0);
    for(float i=0;i<3;i++){ vec3 o=p-vec3(-.7+i*.25,-.29,.45); vec3 c=i<1?#e8304a:i<2?#3aa0ff:#5ad05a; A(r,S(o,.1),c,4); A(r,Y(o-vec3(0,.12,0),.05,.035,.01),#dff2ff,2); A(r,Y(o-vec3(0,.18,0),.025,.045,.01),#8a5a30,0); }
    for(float i=0;i<8;i++) A(r,Y(p-vec3(.42+.13*sin(i*2.4),-.38+floor(i/3)*.035,.48+.1*cos(i*2.4)),.014,.075,.006),#ffc93a,1);
    vec3 b=p-vec3(.74,-.26,.42); B(r,E(b,vec3(.13,.15,.12)),#a8703c,0,.01); A(r,T(b-vec3(0,.12,0),.05,.025),#ffd24a,1); A(r,E(b-vec3(0,.18,0),vec3(.09,.05,.08)),#a8703c,0);` },
  ledge: { yaw: -0.3, pitch: 0.3, zoom: 1.32, shadow: .1, y: -.12, body: `float n=.09*fbm(p*3.5)+.03*sin(p.y*16);
    A(r,(X(p-vec3(-.72,-.62,0),vec3(.42-.1*smoothstep(0,-1,p.y),.5,.5),.05)-n)*.7,mix(#8a6a4a,#5a4230,noise(p*4)),0); A(r,(X(p-vec3(-.72,-.1,0),vec3(.46,.07,.53),.05)-n*.4)*.8,#5fa03c,0);
    A(r,(X(p-vec3(.66,-.55,-.1),vec3(.32-.12*smoothstep(0,-1,p.y),.6,.36),.05)-n)*.7,mix(#8a6a4a,#5a4230,noise(p*4)),0); A(r,(X(p-vec3(.66,.06,-.1),vec3(.36,.07,.4),.05)-n*.4)*.8,#5fa03c,0);
    A(r,X(p-vec3(.66,.24,-.05),vec3(.17,.1,.15),.03),#a49eac,0); ${gem('.66,.6,-.05', 0.17, '#ff5ad0')} for(float i=0;i<4;i++) A(r,S(p-vec3(.66+.32*cos(i*1.6+.5),.6+.26*sin(i*1.6+.5),.1),.022),#fff0a0,3);
    A(r,L(p,vec3(-.42,-.1,.2),vec3(-.42,.35,.2),.045,.04),#7a4a22,0); A(r,L(p,vec3(-.42,.28,.2),vec3(-.2,-.0,.18),.02,.02),#d8b27a,0); A(r,L(p,vec3(-.2,.0,.18),vec3(-.16,-.45,.18),.02,.02),#d8b27a,0);
    A(r,E(p-vec3(0,-.98,.1),vec3(.34,.12,.3)),#e8f0ff,0); A(r,E(p-vec3(-.15,-.92,.25),vec3(.2,.12,.18)),#ffffff,0); A(r,E(p-vec3(.17,-.93,.2),vec3(.18,.11,.18)),#ffffff,0);` },
  sphinx: { yaw: -0.42, zoom: 1.3, shadow: 1.15, body: `vec3 st=mix(#d8b06a,#b0844a,noise(p*5));
    A(r,X(p-vec3(0,-.93,-.05),vec3(.72,.08,.85),.02),#9a7a4a,0); B(r,E(p-vec3(0,-.5,-.35),vec3(.42,.36,.55)),st,0,.05); B(r,E(q-vec3(.34,-.62,-.6),vec3(.2,.26,.28)),st,0,.05); B(r,E(p-vec3(0,-.4,.12),vec3(.34,.42,.3)),st,0,.1);
    B(r,L(q,vec3(.24,-.76,.1),vec3(.25,-.78,.68),.12,.11),st,0,.05); for(float i=-1;i<2;i++) K(r,L(q,vec3(.25+i*.06,-.75,.76),vec3(.25+i*.06,-.68,.82),.012,.012),#5e4222);
    vec3 h=p-vec3(0,.34,.16),g=vec3(abs(h.x),h.yz); float cl=max(E(h-vec3(0,-.02,-.08),vec3(.5+.12*smoothstep(.1,-.5,h.y),.52,.36)),-h.y-.46); vec3 cc=mix(#2f5fb8,#ffc93a,step(0,sin(h.y*34+abs(h.x)*6)));
    A(r,cl,cc,0); A(r,L(g,vec3(.4,-.25,.0),vec3(.3,-.6,.18),.14,.1),cc,0); B(r,E(h-vec3(0,-.02,.13),vec3(.33,.36,.27)),st,0,.01); A(r,X(h-vec3(0,.3,.24),vec3(.31,.05,.08),.02),#ffc93a,1); A(r,L(h,vec3(0,.32,.32),vec3(0,.5,.36),.05,.03),#ffc93a,1);
    A(r,L(g,vec3(.08,.02,.4),vec3(.2,.02,.35),.022,.018),#4a3018,0); A(r,L(g,vec3(.07,.13,.4),vec3(.21,.15,.34),.02,.014),#2f3f70,0); B(r,E(h-vec3(0,-.08,.4),vec3(.045,.08,.05)),st,0,.03); A(r,L(g,vec3(0,-.2,.385),vec3(.09,-.18,.37),.018,.012),#6b3a1c,0);
    A(r,X(h-vec3(0,-.42,.32),vec3(.05,.12,.05),.02),#ffc93a,1); A(r,L(p,vec3(.3,-.6,-.85),vec3(.75,-.4,-.7),.05,.04),st,0); A(r,S(p-vec3(.78,-.34,-.68),.09),#8a5a30,0);` },
  library: { yaw: -0.35, zoom: 1.26, shadow: 1, body: `vec3 wd=mix(#7a4622,#5c3216,noise(p*vec3(3,20,3)));
    A(r,X(p-vec3(0,0,-.2),vec3(.72,.98,.06),.02),wd*.6,0); A(r,X(q-vec3(.7,0,0),vec3(.06,1,.26),.02),wd,0); for(float i=0;i<4;i++) A(r,X(p-vec3(0,-.94+i*.62,0),vec3(.74,.05,.27),.015),wd,0); A(r,X(p-vec3(0,1,0),vec3(.8,.06,.32),.03),#8f5428,0);
    for(float j=0;j<3;j++) for(float i=0;i<8;i++){ float s=sin(i*3.7+j*5.1),h=.19+.05*s; if(j==1&&i>2&&i<5) continue; vec3 o=vec3(-.56+i*.16,-.88+j*.62+h,.04+.03*s); vec3 b=rz(p-o,i>6?.12:0); vec3 c=s>.5?#c2342e:s>0?#2f6fb0:s>-.5?#3f8c4a:#c98a2e; A(r,X(b,vec3(.07,h,.17),.02),c,0); A(r,X(b-vec3(0,h*.5,.02),vec3(.072,.015,.155),.004),#ffd24a,1); A(r,X(b-vec3(0,-h*.5,.02),vec3(.072,.015,.155),.004),#ffd24a,1); }
    vec3 k=rx(p-vec3(0,.02,.38),-.08); A(r,X(k,vec3(.24,.29,.08),.02),#7a3fb0,0); A(r,X(k-vec3(.02,0,0),vec3(.235,.265,.06),.005),#fff6e0,0); A(r,X(k-vec3(0,0,.075),vec3(.24,.29,.015),.01),#8f4fc8,0); { vec3 p=k; vec3 q=vec3(abs(p.x),p.yz); ${eyes('.095', '.06', '.09', '.048')} ${mouth('-.03', '.095', '.06')} ${blush('.17', '-.02', '.09')} }
    for(float i=0;i<4;i++) A(r,X(rx(q-vec3(.21,.26,.46),0),vec3(.035,.035,.012),.006),#ffd24a,1);` },
  campfire: { yaw: -0.25, pitch: 0.2, zoom: 1.24, shadow: 1.1, y: -.05, body: `
    for(float i=0;i<10;i++){ float a=i*.6283; A(r,E(p-vec3(cos(a)*.68,-.92,sin(a)*.55),vec3(.16,.12+.02*sin(i*5),.15)),mix(#8f8a96,#5f5b68,.5+.5*sin(i*4)),0); }
    for(float i=0;i<5;i++){ float a=i*1.257+.3; A(r,L(p,vec3(cos(a)*.52,-.9,sin(a)*.42),vec3(-cos(a)*.08,-.6,-sin(a)*.06),.09,.075),mix(#6b4322,#3a2010,noise(p*12)),0); }
    vec3 f=p-vec3(0,-.25,0); float w=.05*sin(p.y*9+p.x*4); vec3 fc=mix(#ff4a10,#ffb020,smoothstep(.5,-.4,f.y+length(f.xz)*.4));
    B(r,E(f-vec3(w,-.05,0),vec3(.42,.46,.36)),fc,3,.05); B(r,L(f,vec3(w,.25,0),vec3(.08+w,.98,0),.27,.02),fc,3,.12); B(r,L(f,vec3(-.24,.05,0),vec3(-.4+w,.62,0),.17,.015),fc,3,.1); B(r,L(f,vec3(.26,.05,0),vec3(.42+w,.5,.02),.16,.015),fc,3,.1);
    B(r,E(f-vec3(0,-.14,.2),vec3(.25,.27,.2)),#ffe27a,3,.06); A(r,S(q-vec3(.12,-.3,.42),.05),#4a1408,2); A(r,max(length(vec2(length(p.xy-vec2(0,-.38))-.07,p.z-.41))-.02,p.y+.38),#4a1408,0);
    A(r,L(p,vec3(.98,-.9,.35),vec3(.5,.12,.3),.028,.02),#8a5a30,0); vec3 m=rz(p-vec3(.52,.08,.3),-.43); A(r,Y(m,.11,.095,.04),mix(#fff6e8,#c98a4a,smoothstep(.0,.12,m.y)),0);
    vec3 b=ry(p-vec3(-.75,-.93,.55),.4); A(r,X(b,vec3(.22,.045,.16),.01),#a5333a,0); A(r,X(b-vec3(0,.05,0),vec3(.2,.012,.145),.005),#fff6e0,0);` },
  armory: { yaw: -0.25, zoom: 1.3, shadow: 1.1, body: `
    float br=length(p.xz-vec2(-.42,-.1)); A(r,max(br-.34-.06*cos((p.y+.62)*3.4),abs(p.y+.62)-.38),mix(#9c6230,#5e3514,smoothstep(.04,.0,abs(fract(atan(p.x+.42,p.z+.1)*2.4)-.5)*.3)),0); for(float i=-1;i<2;i+=2) A(r,Y(p-vec3(-.42,-.62+i*.24,-.1),.035,.385,.01),#6d7588,1);
    for(float i=0;i<3;i++){ vec3 s=rz(p-vec3(-.58+i*.16,-.25,-.1+.08*sin(i*3)),-.22+i*.2); A(r,L(s,vec3(0,.12,0),vec3(0,.38,0),.035,.035),#4a2f1c,0); A(r,X(s-vec3(0,.12,0),vec3(.15,.03,.04),.01),#c9973a,1); A(r,S(s-vec3(0,.43,0),.055),#c9973a,1); A(r,X(s-vec3(0,-.1,0),vec3(.06,.24,.02),.01),#c4cad6,1); }
    vec3 d=rx(p-vec3(.38,-.35,.25),-.12); float sh=max(length(vec2(d.x,d.y*.92+.12*smoothstep(0,-.6,d.y)))-.55,abs(d.z+.35*dot(d.xy,d.xy)*.6)-.05); A(r,sh*.75,mix(#b8342c,#e8dcc0,step(0,d.x*d.y)),0); A(r,(length(vec2(length(d.xy*vec2(1,.94))-.53,d.z+.07))-.05)*.8,#aab2c2,1);
    eye(r,vec3(abs(d.x),d.yz),vec3(.17,.1,.06),.11,vec3(-.1,0,1),#3a6fb0,.55,#aab2c2,.15); A(r,L(vec3(abs(d.x),d.yz),vec3(.03,-.06,.1),vec3(.2,-.1,.06),.06,.015),#8d95a5,1); K(r,E(d-vec3(0,-.23,.06),vec3(.13,.08,.1)),#3a1014);
    vec3 a=rz(p-vec3(.72,.1,-.3),-.18); A(r,L(a,vec3(0,-1.05,0),vec3(0,.7,0),.04,.035),#7a4a22,0); float ax=max(length(a.xy-vec2(.02,.5))-.33,-(length(a.xy-vec2(-.02,.88))-.24)); ax=max(ax,-(length(a.xy-vec2(-.02,.12))-.24)); A(r,max(ax,abs(a.z)-.04)*.8,#c4cad6,1);` },
  mirror: { yaw: -0.28, zoom: 1.26, shadow: .9, body: `vec3 b=p-vec3(0,.12,0); float e=length(b.xy/vec2(.56,.82)); float an=atan(b.x,b.y);
    A(r,max((e-1)*.5,abs(b.z)-.03),mix(#bfe4ff,#6fa4d8,smoothstep(-.6,.6,b.x+b.y+.12*sin(b.y*5))),2); A(r,(length(vec2((e-1.02)*.6,b.z))-.075-.018*sin(an*16))*.75,#e0aa3c,1);
    for(float i=0;i<4;i++){ float a=i*1.5708; vec3 o=vec3(sin(a)*.62,cos(a)*.9,.04); A(r,S(b-o,.1),i<1?#e8304a:#ffc93a,i<1?2.0:1.0); }
    eye(r,vec3(abs(b.x),b.yz),vec3(.2,.17,.03),.125,vec3(.3,0,1),#7a3fb0,.2,#8fbfe8,.25); A(r,L(b,vec3(-.32,.36,.05),vec3(-.1,.33,.05),.025,.018),#2a4a78,0); A(r,L(b,vec3(.1,.4,.05),vec3(.32,.46,.05),.018,.025),#2a4a78,0);
    A(r,L(b,vec3(-.16,-.18,.04),vec3(.05,-.24,.05),.024,.026),#2a2a50,0); A(r,L(b,vec3(.05,-.24,.05),vec3(.23,-.1,.04),.026,.02),#2a2a50,0); A(r,L(b,vec3(-.3,-.4,.03),vec3(-.12,-.58,.03),.018,.01),#ffffff,3); 
    A(r,L(q,vec3(.42,-.55,-.02),vec3(.56,-.94,.12),.06,.05),#c98a2e,1); A(r,S(q-vec3(.57,-.93,.15),.08),#c98a2e,1); A(r,L(p,vec3(0,-.6,-.05),vec3(0,-.92,-.4),.05,.05),#c98a2e,1);` },
  nest: { yaw: -0.2, pitch: 0.24, zoom: 1.24, shadow: 1.15, y: -.1, body: `
    vec3 n=p-vec3(0,-.68,0); float a=atan(n.x,n.z); float t=length(vec2(length(n.xz)-.62,n.y*1.0))-.24; t-=.05*sin(a*22+n.y*30)*sin(a*9-n.y*26); A(r,t*.55,mix(#a87a42,#5e3d1c,noise(p*14)),0); A(r,Y(n-vec3(0,-.18,0),.1,.6,.05),#6b4826,0);
    for(float i=0;i<16;i++){ float b=i*.785+.3*sin(i*3); vec3 o=vec3(cos(b)*.64,.02+.16*sin(i*2.7),sin(b)*.64),d=vec3(-sin(b+.4*sin(i*5)),.35*sin(i*4),cos(b+.4*sin(i*5)))*.36; A(r,L(n,o-d,o+d,.028,.012),mix(#c99a5a,#7a4f26,.5+.5*sin(i*7)),0); }
    vec3 g=rz(p-vec3(0,-.05,.02),.1); float eg=E(g-vec3(0,0,0),vec3(.44-.09*smoothstep(-.2,.6,g.y),.58,.43-.09*smoothstep(-.2,.6,g.y))); vec3 ec=#fff0d8; for(float i=0;i<11;i++){ float z=.85-i*.16,b=i*2.4; vec3 o=vec3(cos(b)*sqrt(1-z*z)*.42,z*.56,sin(b)*sqrt(1-z*z)*.42); if(abs(o.x)<.28&&o.z>.2&&o.y<.25) continue; ec=mix(ec,#5fb8c8,smoothstep(.02,-.0,length(g-o)-.07-.03*sin(i*3))); } A(r,eg*.8,ec,2);
    { vec3 p=g; vec3 q=vec3(abs(p.x),p.yz); ${eyes('.14', '.06', '.405', '.052')} ${mouth('-.05', '.425', '.04', false)} ${blush('.24', '-.03', '.36')} }
    vec3 f=rz(p-vec3(.62,-.42,.45),-.7); A(r,E(f,vec3(.07,.24,.02)),#e8eef8,0); A(r,L(f,vec3(0,-.34,.01),vec3(0,.2,.02),.012,.006),#b8a888,0);` },
  gambler: { yaw: -0.25, zoom: 1.4, y: .13, shadow: 1.1, body: `${place(without('skeleton', 'float cap=', 'vec3 s=rz', 'vec3 h=rx').replace('#4fd8ff', '#ffb52e'), '0,.12,-.2', 0.95)}
    vec3 h=rz(p-vec3(.04,.93,-.2),-.14); A(r,Y(h,.025,.46,.015),#2a2430,0); A(r,Y(h-vec3(0,.2,0),.2,.3-.03*sin(h.y*4),.03),#2a2430,0); A(r,Y(h-vec3(0,.07,0),.045,.315,.01),#c2342e,0); A(r,X(rz(h-vec3(.2,.17,.28),-.2),vec3(.075,.11,.01),.005),#fff6e0,0);
    A(r,E(q-vec3(.1,.27,.05),vec3(.11,.07,.05)),#c2342e,0); A(r,S(p-vec3(0,.27,.07),.045),#8c2020,0);
    A(r,Y(p-vec3(0,-.52,.42),.045,.78,.02),#2f7a45,0); A(r,T(p-vec3(0,-.52,.42),.78,.06),#8a4a24,2); A(r,Y(p-vec3(0,-.8,.35),.24,.12,.03),#6b3a1c,0); A(r,Y(p-vec3(0,-.97,.35),.03,.4,.02),#6b3a1c,0);
    vec3 c=rz(p-vec3(.5,-.12,.3),2.5); A(r,max(abs(Y(c,.17,.13-.03*c.y,.01))-.012,c.y-.15),#a8602a,2);
    for(float i=0;i<2;i++){ vec3 d=ry(rx(p-vec3(-.3+i*.34,-.34,.72-.1*i),i*.0),.5+i*.9); A(r,X(d,vec3(.13),.035),#fffaf0,2); for(float j=-1;j<2;j++){ A(r,S(d-vec3(j*.065,.065*j*(1-2*i),.128),.024),#c2202a,0); A(r,S(d-vec3(j*.06,.128,j*.06),.024),#1a1014,0); } A(r,S(d-vec3(.128,0,0),.035),#1a1014,0); A(r,S(d-vec3(-.128,0,0),.035),#1a1014,0); }
    for(float i=0;i<5;i++) A(r,Y(p-vec3(.42,-.45+i*.04,.72),.016,.09,.006),#ffc93a,1); for(float i=0;i<3;i++) A(r,Y(p-vec3(-.6,-.45+i*.04,.5),.016,.09,.006),#ffc93a,1);` },
}
