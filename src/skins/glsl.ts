/** Общие функции шума. Работают по 3D-позиции, поэтому не зависят от развёртки. */
export const NOISE = /* glsl */ `
// случайные числа лежат в текстуре 64³: формула в шейдере разворачивалась в тысячи инструкций и собиралась секундами
uniform highp sampler3D tNoise;
vec3 h33(vec3 p){ return texelFetch(tNoise,ivec3(floor(p))&63,0).rgb; }
float h31(vec3 p){ return h33(p).x; }
float h21(vec2 p){ return h33(vec3(p,7.0)).x; }
vec2 h22(vec2 p){ return h33(vec3(p,3.0)).xy; }
float vn(vec3 p){ vec3 i=floor(p), f=p-i; f=f*f*f*(f*(f*6.0-15.0)+10.0); return textureLod(tNoise,(i+f+.5)/64.0,0.0).r; }
const mat3 ROT=mat3(0.00,0.80,0.60,-0.80,0.36,-0.48,-0.60,-0.48,0.64);
float fbm(vec3 p,int n){ float a=0.5,s=0.0,t=0.0; for(int i=0;i<n;i++){ s+=a*vn(p); t+=a; a*=0.5; p=ROT*p*2.03+11.7; } return s/t; }
// x: расстояние до центра, y: расстояние до границы, zw: номер ячейки
vec4 voro(vec3 p){
  vec3 i=floor(p), f=p-i; float d=9.0; vec3 mg=vec3(0), mr=vec3(0);
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 g=vec3(x,y,z), r=g+h33(i+g)-f; float q=dot(r,r); if(q<d){d=q;mg=g;mr=r;} }
  float b=9.0;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 g=mg+vec3(x,y,z), r=g+h33(i+g)-f; vec3 e=r-mr; if(dot(e,e)>1e-5) b=min(b,dot(0.5*(mr+r),normalize(e))); }
  vec3 h=h33(i+mg+31.0); return vec4(sqrt(d),b,h.xy);
}
vec2 rot2(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
float sat(float x){ return clamp(x,0.0,1.0); }
// порог, при котором тексель поцарапан: 1 цел, ближе к 0 глубокая царапина
float scratches(vec2 p){
  // четыре слоя вдоль ствола (так винтовку кладут и задевают) и два слоя коротких поперечных
  float o=1.0;
  for(int L=0;L<6;L++){ float fl=float(L); bool along=L<4; vec2 sz=L<2?vec2(74.0,11.0):along?vec2(27.0,5.5):vec2(17.0,12.0); float an=along?(fl-1.5)*.13+.05:1.0+fl*.45; vec2 u=rot2(p,an)+fl*53.0; vec2 c=floor(u/sz), f=(fract(u/sz)-.5)*sz; vec3 h=h33(vec3(c,fl+2.0)), k=h33(vec3(c,fl+40.0));
    if(h.x>(along?.46:.24)) continue; f.y-=(h.y-.5)*sz.y*.6; f=rot2(f,(h.z-.5)*(along?.16:.5)); f.y+=sin(f.x*.07+h.y*6.0)*.9; float len=sz.x*(.10+.34*k.x*k.x); float t=clamp(abs(f.x)/len,0.0,1.0); float d=abs(f.y)+max(0.0,abs(f.x)-len)*1.5; float wd=.22*k.y*(1.0-t);
    float m=(1.0-smoothstep(wd*.3,wd+.80,d))*(1.0-.55*t); o=min(o,mix(1.0,.22+.74*k.z,m)); }
  return o;
}
`;

/** Узоры. q: позиция в мм, n: нормаль, mk: края, AO, впадины. Каждый узор меняет цвет, блеск, металл и рельеф. */
export const PATTERNS = /* glsl */ `
struct S { vec3 c; float r; float m; float e; float coat; vec3 tilt; };
#define Q(x) ((x)*uScale)

// плоскость, на которую смотрит грань
vec2 dom(vec3 q, vec3 n){ vec3 a=abs(n); if(a.y>a.z&&a.y>a.x) return vec2(q.x,q.z+300.0); if(a.x>a.z) return vec2(q.z+600.0,q.y); return vec2(q.x*sign(n.z)+900.0*step(n.z,0.0),q.y); }

// сучки: x, y, радиус в мм. Те же числа в blender/lib/materials.py (KNOTS), цвет и рельеф должны совпадать
const vec3 KNOT[5]=vec3[5](vec3(-394,-44,7.5),vec3(-312,-36,5.5),vec3(-427,-104,5.0),vec3(188,-14,5.0),vec3(-150,-92,4.5));
// у рукоятки волокно идёт вдоль неё, а не вдоль ствола
vec3 along(vec3 q){ return q.x>-190.0&&q.x<-100.0&&q.y<-48.0?vec3(dot(q.xy,vec2(-.375,-.927)),dot(q.xy,vec2(.927,-.375)),q.z):q; }
void woodBase(vec3 q, vec3 c, inout S s){
  float kl=9.0, bend=0.0; for(int i=0;i<5;i++){ vec2 d=(q.xy-KNOT[i].xy)*vec2(.62,1.0); float l=length(d)/KNOT[i].z; if(l<kl) kl=l; bend+=d.y*exp(-l*l*.30)*.85; }
  q=along(q); q.y-=bend; // волокна обтекают сучок
  vec3 w=q+vec3(0,uSeed*13.0,0); w.yz+=(vec2(vn(w*vec3(.011,.03,.03)),vn(w*vec3(.012,.03,.03)+9.0))-.5)*22.0;
  float rings=fbm(w*vec3(.0045,.085,.085),3);
  float g=.5+.5*sin(rings*42.0+w.y*.12);
  float fib=fbm(q*vec3(.012,.60,.60),4), pore=smoothstep(.58,.74,fbm(q*vec3(.028,1.5,1.5)+40.0,2));
  float d=mix(rings*1.25-.12,g,.30);
  s.c=c*mix(.42,1.50,sat(d))*mix(.45,1.55,sat((fib-.5)*1.9+.5)); s.c=mix(s.c,s.c*vec3(1.10,.98,.84),g*.4);
  s.c*=1.0-.55*pore; s.r+=(.5-fib)*.22+.12*pore;
  float kr=.5+.5*sin(kl*13.0+rings*8.0); s.c*=mix(1.0,mix(.20,.62,kr),smoothstep(1.12,.82,kl)); s.c*=1.0-.45*smoothstep(.35,.0,abs(kl-1.05)); s.c*=1.0-.6*smoothstep(.22,.05,kl);
}
void metalBase(vec3 q, inout S s){ float a=fbm(q*vec3(.03,.5,.5),3), b=fbm(q*.045+5.0,3); s.r+=(a-.5)*.07+(b-.5)*.05; s.c*=.95+.10*b; }

int gZ; // зона текселя: узор может вести себя по-разному на дереве, стволе и листе
float relief(vec3 q, vec3 n);
#if defined(P_CLASSIC)
// старое железо: масло, бурая патина, ржавчина в щелях, голый металл на рёбрах. uC1 патина, uC2 масло, uC3 голая сталь
vec3 ramp3(vec3 a, vec3 b, vec3 c, float t){ return t<.5?mix(a,b,sat(t*2.0)):mix(b,c,sat(t*2.0-1.0)); }
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  float big=fbm(Q(q)*.030+uSeed,4), mid=fbm(Q(q)*.13+2.0,5), fine=fbm(Q(q)*.80+4.0,3);
  if(gZ==2){ // доска: грязь, потёртые рёбра, царапины вдоль волокна
    woodBase(q,s.c,s); vec3 w=along(q); float gr=smoothstep(.45,.64,fbm(Q(q)*.014+9.0,4)); s.c*=mix(vec3(1),vec3(.40,.35,.32),gr*.75);
    float e=smoothstep(.22,.70,mk.x*(.25+1.5*mid)), dg=smoothstep(.80,.86,vn(w*vec3(.035,1.1,1.1)+7.0))*smoothstep(.45,.6,big);
    vec3 raw=mix(vec3(.150,.088,.050),vec3(.300,.200,.125),fine); s.c=mix(s.c,raw,max(e*.62,dg*.40)); s.r=mix(s.r+(mid-.5)*.3,.82,max(e,gr*.5)); s.c*=1.0-.55*mk.z; return; }
  s.c*=.50+big;
  if(gZ==6){ // цвета побежалости: у трубки по всей длине, у ствола ближе к дулу
    float tube=step(10.8,q.y)*step(q.x,262.0); float t=mix((q.x-262.0)*.0056+(big-.5)*.8,(q.x-100.0)*.0066+(big-.5)*1.5,tube);
    vec3 hot=t<.30?mix(s.c,vec3(.20,.12,.050),sat(t/.30)):t<.52?mix(vec3(.20,.12,.050),vec3(.17,.060,.070),(t-.30)/.22):t<.75?mix(vec3(.17,.060,.070),vec3(.055,.062,.16),(t-.52)/.23):mix(vec3(.055,.062,.16),vec3(.085,.085,.09),sat((t-.75)/.25));
    vec3 cop=ramp3(vec3(.085,.048,.032),vec3(.215,.095,.050),vec3(.060,.045,.048),sat(t)); s.c=mix(hot,cop,tube)*(.75+.5*mid); }
  float pt=smoothstep(.46,.62,fbm(Q(q)*vec3(.017,.034,.024)+11.0,4)), oil=smoothstep(.52,.63,fbm(Q(q)*vec3(.026,.052,.030)+17.0,4));
  s.c=mix(s.c,uC1,pt*.55); s.c=mix(s.c,uC2,oil*.50); s.r+=(.5-oil)*.10;
  float em=smoothstep(.26,.70,mk.x*(.25+1.45*mid));
  float sc=smoothstep(.66,.40,scratches(dom(q,n)))*smoothstep(.38,.56,big);
  float bare=max(em*.85,max(sc*.70,smoothstep(.745,.765,mid)*.8)); s.c=mix(s.c,uC3*mix(.62,1.25,mid),bare); s.r=mix(s.r+(mid-.5)*.30,.34,bare); s.m=mix(s.m,1.0,bare); s.coat*=1.0-bare;
  float rm=smoothstep(.615,.700,big*.62+mid*.38+mk.z*.24)*(1.0-.65*em); float f=fine*.6+mid*.4;
  vec3 rc=ramp3(vec3(.036,.015,.009),vec3(.118,.044,.017),vec3(.205,.086,.033),sat((f-.32)/.36)); s.c=mix(s.c,rc,rm); s.r=mix(s.r,.88,rm); s.m*=1.0-.95*rm; s.coat*=1.0-rm;
  s.c*=1.0-.35*mk.z;
}
float relief(vec3 q, vec3 n){ if(gZ==2) return 0.0; float m=fbm(Q(q)*.13+2.0,5), b=fbm(Q(q)*.030+uSeed,4); return .14*smoothstep(.61,.72,b*.62+m*.38)*(.5+fbm(Q(q)*.8+4.0,2))-.10*smoothstep(.745,.765,m); }
#elif defined(P_RUST)
float cover(vec3 q){ float a=fbm(Q(q)*.016+uSeed,4), b=fbm(Q(q)*.10+3.0,4); return a*.62+b*.38; }
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  float cv=cover(q)+mk.z*.16+mk.x*.05-.03*n.y, k=smoothstep(.45,.545,cv), deep=smoothstep(.52,.68,cv);
  float f=fbm(Q(q)*.33,4), g=vn(Q(q)*1.2);
  vec3 ru=mix(uC2,uC3,smoothstep(.35,.62,f)); ru=mix(ru,uC1,deep*.75); ru*=.72+.5*g;
  vec3 pt=s.c*(.75+.45*fbm(Q(q)*.05,3)); float rim=smoothstep(.40,.45,cv)*(1.0-k); pt=mix(pt,uC2*.75,rim*.7);
  s.c=mix(pt,ru,k); s.r=mix(s.r,.93-.12*g,k); s.m*=1.0-k*.97; s.coat*=1.0-k;
}
float relief(vec3 q, vec3 n){ float cv=cover(q); float k=smoothstep(.45,.56,cv); return k*(.10+.22*fbm(Q(q)*.30,3)-.12*vn(Q(q)*.9)) ; }
#elif defined(P_SIGN)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec4 g=gfx(q,n); float side=smoothstep(.30,.60,abs(n.z));
  vec2 h=dom(q,n)*.62; vec2 a=mod(h,vec2(1,1.732))-vec2(.5,.866), b=mod(h-vec2(.5,.866),vec2(1,1.732))-vec2(.5,.866); float hx=min(dot(a,a),dot(b,b));
  s.c=uC0; s.c=mix(s.c,g.rgb,g.a*side); s.c*=.93+.12*smoothstep(.10,.22,hx);
  float dirt=fbm(Q(q)*vec3(.03,.012,.03)+uSeed,4); s.c*=mix(1.0,.78,smoothstep(.5,.75,dirt)); s.r+=.16*smoothstep(.45,.7,dirt);
}
float relief(vec3 q, vec3 n){ vec4 v=voro(vec3(q.xy*.021,sign(n.z)*3.0+uSeed)); float d=v.x; return -.75*smoothstep(.34,.0,d)*step(.62,v.z); }
#elif defined(P_SCRAP)
vec4 plates(vec3 q){ vec3 p=Q(q)*vec3(.020,.030,.030)+uSeed; p+=(vec3(vn(q*.05),vn(q*.05+7.0),0)-.5)*.10; return voro(p); }
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec4 v=plates(q); float id=v.z, d=v.y/.026, br=fbm(rot2(q.xy,id*6.28).xyx*vec3(.05,1.1,0)+q.z*.2+id*50.0,3);
  vec3 c=id<.30?uC0:id<.52?uC1:id<.78?uC2:uC3; float paint=step(.30,id)*step(id,.52);
  float r=.26+.30*v.w; s.c=c*(.80+.38*br); s.r=r+(br-.5)*.18; s.m=mix(1.0,.15,paint*smoothstep(.62,.45,br));
  float ru=smoothstep(.55,.70,fbm(q*.06+id*9.0,4)); s.c=mix(s.c,vec3(.20,.075,.028)*(.7+br),ru*.75); s.r=mix(s.r,.9,ru*.7); s.m*=1.0-ru*.85;
  float t=1.0-smoothstep(1.2,7.5,d); vec3 heat=mix(vec3(.18,.22,.42),mix(vec3(.36,.15,.30),vec3(.62,.42,.16),smoothstep(3.0,6.0,d)),smoothstep(1.4,3.4,d));
  s.c=mix(s.c,heat,t*.62); float w=1.0-smoothstep(1.0,1.5,d); s.c=mix(s.c,vec3(.42,.41,.40)*(.7+.5*vn(q*.8)),w); s.r=mix(s.r,.36,w); s.m=mix(s.m,1.0,max(w,t*.8));
}
float relief(vec3 q, vec3 n){ vec4 v=plates(q); float d=v.y/.026; float w=sqrt(max(0.0,1.0-d*d/2.0)); return w*(.55+.35*vn(q*.62)) + (v.w-.5)*.25*smoothstep(1.2,2.2,d); }
#elif defined(P_CARBON)
vec4 chip(vec3 q, vec3 n){
  vec2 u=dom(q,n)*uScale; float best=-1.0; vec4 o=vec4(0);
  for(int i=0;i<5;i++){ float a=float(i)*.83+uSeed; vec2 p=rot2(u,a)+float(i)*37.1; p.y+=(vn(vec3(p*.06,float(i)))-.5)*5.0; vec2 sz=vec2(17.0,5.2); vec2 c=floor(p/sz); c.x=floor((p.x+h21(vec2(c.y,float(i)))*17.0)/sz.x);
    vec3 h=h33(vec3(c,float(i)+uSeed)); vec2 f=vec2(fract((p.x+h21(vec2(floor(p.y/sz.y),float(i)))*17.0)/sz.x),fract(p.y/sz.y)); float rag=vn(vec3(p*.7,float(i)))*.22;
    float in_=step(rag*.6,min(f.y,1.0-f.y))*step(rag*.35,min(f.x,1.0-f.x)); float pr=h.x*in_; if(pr>best){ best=pr; o=vec4(h.y,h.z,a,p.y);} }
  return o;
}
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec4 k=chip(q,n); float fib=.5+.5*sin(k.w*5.2+vn(q*.4)*4.0); float b=pow(k.x,1.7);
  s.c=mix(uC0,uC1,b*.85)*(.62+.62*fib); s.c=mix(s.c,uC3,step(.93,k.x)*.4); s.r=mix(.52,.26,k.y); s.m=.55; s.coat=1.0;
  vec2 d=vec2(cos(k.z*3.0+k.x*6.28),sin(k.z*3.0+k.x*6.28)); vec3 t=normalize(cross(n,vec3(.31,.87,.38))), bt=cross(n,t); s.tilt=(t*d.x+bt*d.y)*(.10+.26*k.y);
}
float relief(vec3 q, vec3 n){ return 0.0; }
#elif defined(P_MATTE)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){ float a=fbm(Q(q)*.03+uSeed,3), g=vn(q*1.4); s.c=mix(s.c,uC1,a*.5)*(.93+.14*g); s.r+=(g-.5)*.10+(a-.5)*.06; }
float relief(vec3 q, vec3 n){ return .025*vn(q*1.1); }
#elif defined(P_SAND)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  float g=vn(q*1.5), sp=step(.83,vn(q*1.05+20.0)), a=fbm(Q(q)*.02+uSeed,3); s.c=mix(s.c,uC2,a*.35); s.c=mix(s.c,uC3,sp*.25); s.c*=.92+.16*g; s.r+=(g-.5)*.12; s.c=mix(s.c,uC1,smoothstep(.2,.9,mk.z)*.5);
}
float relief(vec3 q, vec3 n){ return .05*vn(q*1.0)+.02*vn(q*2.1); }
#elif defined(P_CIRCUIT)
vec4 traces(vec3 q, vec3 n){
  vec2 u=dom(q,n)*uScale; float g=3.6; float o=0.0, col=0.0, pad=0.0;
  for(int L=0;L<2;L++){
    vec2 p=L==0?u:u.yx+vec2(171.0,-83.0); float band=floor(p.y/(g*7.0)), yy=p.y;
    float cell=floor(p.x/46.0), fx=fract(p.x/46.0)*46.0; float j0=floor(h21(vec2(cell,band*3.0+float(L)+uSeed))*5.0-2.0), j1=floor(h21(vec2(cell+1.0,band*3.0+float(L)+uSeed))*5.0-2.0);
    float y0=j0*g, y1=j1*g, st=20.0; yy+=mix(y0,y1,clamp((fx-st)/max(abs(y1-y0),.001),0.0,1.0));
    float lane=floor(yy/g), f=(fract(yy/g)-.5)*g; vec2 sg=vec2(floor((p.x+h21(vec2(lane,9.0))*60.0)/64.0),lane); vec3 h=h33(vec3(sg,uSeed+float(L)*5.0));
    float on=step(h.x,L==0?.52:.30); float px=fract((p.x+h21(vec2(lane,9.0))*60.0)/64.0)*64.0, a=4.0+h.y*18.0, b=60.0-h.z*20.0;
    float ln=on*smoothstep(.62,.38,abs(f))*step(a,px)*step(px,b); float r=min(length(vec2(px-a,f)),length(vec2(px-b,f))); float ring=on*smoothstep(1.55,1.3,r)*smoothstep(.45,.7,r);
    float gl=on*exp(-abs(f)*1.1)*step(a,px)*step(px,b)*.22; float v=max(max(ln,ring),gl); if(v>o){o=v;col=h.y;} pad=max(pad,ring);
  }
  return vec4(o,col,pad,0);
}
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec4 t=traces(q,n); vec3 c=t.y>.62?uC2:uC1; float zoneOn=smoothstep(.32,.60,fbm(Q(q)*.011+uSeed*3.0,3)); float v=t.x*mix(.25,1.0,zoneOn);
  s.c=mix(mix(s.c,uC3,.5*vn(q*.03)),c,sat(v)); s.e=smoothstep(.05,1.0,v)*mix(.35,1.0,zoneOn); s.r=mix(s.r,.3,v); s.m*=1.0-v;
}
float relief(vec3 q, vec3 n){ vec4 t=traces(q,n); return .10*smoothstep(.3,.8,t.x); }
#elif defined(P_GRAFFITI)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec4 g=gfx(q,n); float sp=vn(q*1.6); float side=smoothstep(.22,.5,abs(n.z)); vec3 b=mix(uC0,uC0*.82,fbm(Q(q)*.02,3));
  float haze=smoothstep(.52,.72,fbm(Q(q)*.012+uSeed,3)+ (sp-.5)*.18); b=mix(b,uC2,haze*.75); float hz2=smoothstep(.55,.70,fbm(Q(q)*.014+uSeed*5.0,3)+(sp-.5)*.16); b=mix(b,uC1,hz2*.8);
  s.c=mix(b,g.rgb,g.a*side); s.r=mix(s.r+.08*sp,.34,g.a*side*.8);
}
float relief(vec3 q, vec3 n){ return .06*gfx(q,n).a*smoothstep(.22,.5,abs(n.z)); }
#elif defined(P_GLITCH)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec2 u=dom(q,n)*uScale; float bandH=5.5, band=floor(u.y/bandH); float hb=h21(vec2(band,uSeed)); float sub=floor(u.y/(bandH*(hb>.6?.33:1.0)));
  float off=(h21(vec2(sub,uSeed+4.0))-.5)*90.0*step(.45,hb); float x=u.x+off; float w=mix(9.0,46.0,h21(vec2(sub,8.0))); vec2 c=vec2(floor(x/w),sub); vec3 h=h33(vec3(c,uSeed));
  float big=smoothstep(.40,.62,fbm(vec3((u+vec2(off*.4,0))*.012,uSeed),3)); float on=step(h.x,mix(.10,.72,big));
  vec3 col=h.y<.50?uC1:h.y<.76?uC2:h.y<.92?uC3:vec3(.92); float f=fract(x/w)*w; vec3 k=mix(uC0,col,on);
  float sp1=step(f,1.6)*on, sp2=step(w-f,1.6)*on; k=mix(k,uC3,sp1); k=mix(k,uC2,sp2); float scan=.80+.20*step(.42,fract(u.y/1.45)); k*=mix(1.0,scan,on);
  float px=step(.90,h21(floor(u/2.4)))*step(.5,big)*(1.0-on); k=mix(k,uC1,px); s.c=k; s.e=on*step(h.y,.5)*.9+px*.8; s.r=mix(s.r,.42,on);
}
float relief(vec3 q, vec3 n){ return 0.0; }
#elif defined(P_GOLD)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec4 g=gfx(q,n); float side=smoothstep(.5,.75,abs(n.z)); float bg=g.a*side*(1.0-g.r), st=vn(q*2.0);
  s.c=mix(s.c,uC1,bg*.80); s.r=mix(s.r,.52+.2*st,bg); s.c=mix(s.c,uC2,g.r*g.a*side*.35); s.c=mix(s.c,uC1,smoothstep(.35,1.0,mk.z)*.45); s.r+=.05*(fbm(q*.06,3)-.5);
}
float relief(vec3 q, vec3 n){ vec4 g=gfx(q,n); float side=smoothstep(.5,.75,abs(n.z)); return g.a*side*(g.r*.55-.55+.10*vn(q*1.8)*(1.0-g.r)); }
#elif defined(P_CHROME)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){ float a=fbm(Q(q)*.02+uSeed,3); s.r+=max(0.0,a-.62)*.12; s.c*=.95+.1*a; }
float relief(vec3 q, vec3 n){ return 0.0; }
#elif defined(P_CHAMELEON)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec4 v=voro(q*.95+uSeed); float a=fbm(Q(q)*.012+uSeed,3); s.c=mix(mix(uC0,uC1,smoothstep(.35,.65,a)),s.c,.45); vec3 h=h33(vec3(v.zw*733.0,1.0)); s.tilt=(h-.5)*.17; s.r=.20+.10*v.z; s.c*=.8+.5*h.x;
}
float relief(vec3 q, vec3 n){ return 0.0; }
#elif defined(P_PEARL)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec3 p=Q(q)*.018+uSeed; vec3 w=vec3(fbm(p,3),fbm(p+4.0,3),fbm(p+9.0,3)); float a=fbm(p+w*2.6,4), l=.5+.5*sin((a*9.0+w.x*3.0)*6.28);
  s.c=mix(uC0,uC1,smoothstep(.35,.7,a)); s.c=mix(s.c,uC2,smoothstep(.45,.75,w.y)); s.c=mix(s.c,uC3,l*.22); s.r+=l*.07; s.tilt=(w-.5)*.22;
}
float relief(vec3 q, vec3 n){ vec3 p=Q(q)*.018+uSeed; vec3 w=vec3(fbm(p,3),fbm(p+4.0,3),fbm(p+9.0,3)); return .05*fbm(p+w*2.6,4); }
#elif defined(P_FOREST)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec3 p=Q(q)*vec3(.017,.026,.026)+uSeed; p+=(vec3(fbm(p*2.2,3),fbm(p*2.2+5.0,3),0)-.5)*.75; float j=(vn(q*.9)-.5)*.018;
  s.c=uC0; s.c=mix(s.c,uC2,smoothstep(.520,.530,fbm(p+3.0,2)+j)); s.c=mix(s.c,uC1,smoothstep(.530,.540,fbm(p*1.15+17.0,2)+j)); s.c=mix(s.c,uC3,smoothstep(.590,.600,fbm(p*vec3(1.3,2.1,2.1)+31.0,3)+j));
  float g=vn(q*1.4); s.c*=.90+.18*g; s.r+=(g-.5)*.10;
}
float relief(vec3 q, vec3 n){ return .03*vn(q*1.2); }
#elif defined(P_WINTER)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec3 p=vec3(rot2(Q(q).xy,.42)*vec2(.018,.050),Q(q).z*.012)+uSeed; vec4 v=voro(p), w=voro(p*1.7+vec3(9.0)); vec3 c=v.z<.46?uC0:v.z<.70?uC1:v.z<.86?uC3:uC2; if(w.z>.84) c=uC2; if(w.z<.20) c=uC0;
  float br=fbm(q*vec3(.05,.9,.9),3), scuff=smoothstep(.60,.72,fbm(q*.05+uSeed,4)+ (br-.5)*.25); c=mix(c,uC2*.8,scuff*.45); s.c=c*(.93+.12*br); s.r+=(br-.5)*.16;
}
float relief(vec3 q, vec3 n){ return .05*fbm(q*vec3(.06,.9,.9),3); }
#elif defined(P_DESERT)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec3 u=Q(q); float wr=fbm(u*vec3(.010,.016,.016)+uSeed,3), y=u.y*.060+u.x*.022+wr*4.2+u.z*.02; float br=fbm(vec3(u.x*.05,u.y*.9,u.z*.9),3);
  float t=abs(fract(y)-.5)*2.0+(br-.5)*.34+(fbm(u*.03+9.0,2)-.5)*.8; s.c=uC0; s.c=mix(s.c,uC1,smoothstep(.70,.76,t)); float t2=abs(fract(y*1.0+.32)-.5)*2.0+(br-.5)*.34+(fbm(u*.03+29.0,2)-.5)*.9; s.c=mix(s.c,uC2,smoothstep(.80,.86,t2)); s.c=mix(s.c,uC3,smoothstep(.99,1.05,t));
  float g=vn(q*1.4); s.c*=.88+.14*g+.10*br; s.r+=(g-.5)*.10;
}
float relief(vec3 q, vec3 n){ return .06*fbm(vec3(q.x*.05,q.y*.9,q.z*.9),3); }
#elif defined(P_DIGITAL)
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec3 u=Q(q)+vec3(0,0,40.0); float px=3.4; vec3 a=(floor(u/px)+.5)*px, b=(floor(u/(px*2.0))+.5)*px*2.0; vec3 k=vec3(.020,.030,.030);
  float f1=fbm(b*k+uSeed,2)*.75+fbm(a*k*2.6+uSeed,2)*.25, f2=fbm(b*k*1.2+uSeed+20.0,2)*.72+fbm(a*k*3.0+7.0,2)*.28, f3=fbm(a*k*1.7+uSeed+40.0,2); s.c=uC0; s.c=mix(s.c,uC1,step(.52,f1)); s.c=mix(s.c,uC2,step(.575,f2)); s.c=mix(s.c,uC3,step(.615,f3));
  float g=vn(q*1.4); s.c*=.93+.13*g; s.r+=(g-.5)*.08;
}
float relief(vec3 q, vec3 n){ return .02*vn(q*1.2); }
#elif defined(P_TEMPER)
vec3 ramp(float t){ vec3 c=uC0; c=mix(c,vec3(.78,.60,.24),smoothstep(.12,.30,t)); c=mix(c,uC1,smoothstep(.28,.42,t)); c=mix(c,vec3(.46,.16,.20),smoothstep(.40,.50,t)); c=mix(c,uC2,smoothstep(.48,.58,t)); c=mix(c,uC3,smoothstep(.56,.70,t)); c=mix(c,vec3(.25,.55,.78),smoothstep(.70,.84,t)); c=mix(c,uC0*.9,smoothstep(.86,1.0,t)); return c; }
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  vec3 u=Q(q); float w=fbm(u*.014+uSeed,3); float x=u.x+ (w-.5)*90.0+u.y*.35; float t=.5+.5*sin(x*.0275+1.1); t=pow(t,1.25); t=mix(t,fbm(u*.02+7.0,3),.28); t+=mk.x*.05;
  float br=fbm(q*vec3(.02,1.5,1.5),3); s.c=ramp(sat(t))*(.86+.28*br); s.r+=(br-.5)*.16; s.m=1.0;
}
float relief(vec3 q, vec3 n){ return .012*fbm(q*vec3(.02,1.6,1.6),2); }
#elif defined(P_DAMASCUS)
float layers(vec3 q){ vec3 u=Q(q); vec3 w=vec3(fbm(u*vec3(.012,.03,.03)+uSeed,3),fbm(u*vec3(.014,.034,.034)+8.0,3),0)-.5; float e=0.0; vec4 v=voro(vec3(u.xy*.018+w.xy*1.2,uSeed)); e=smoothstep(.55,.0,v.x)*2.6*step(.35,v.z); return (u.y*.10+u.z*.16+u.x*.012+w.x*9.0+w.y*5.0+e); }
void pat(vec3 q, vec3 n, vec3 mk, inout S s){
  float h=layers(q); float a=.5+.5*sin(h*6.283), b=.5+.5*sin(h*6.283*2.7+1.0); float k=smoothstep(.28,.72,a*.72+b*.28+(vn(q*1.1)-.5)*.16);
  s.c=mix(uC0,uC1,k)*(.88+.2*vn(q*.7)); s.r=mix(.46,.20,k); s.m=1.0;
}
float relief(vec3 q, vec3 n){ float h=layers(q); float a=.5+.5*sin(h*6.283); return .07*smoothstep(.3,.7,a); }
#endif
`;
