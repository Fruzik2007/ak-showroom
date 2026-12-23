/**
 * Генератор карт скина. Работает в пространстве атласа:
 *  1) один раз при загрузке рисует сетки по их UV и получает карты позиций и нормалей в позе покоя;
 *  2) для каждого скина полноэкранный проход считает узор по 3D-позиции и пишет три карты сразу (MRT).
 * Проход разбит на полосы, поэтому смена скина не роняет кадр.
 */
import {
  BufferGeometry, Color, DoubleSide, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, NoColorSpace, OrthographicCamera,
  RGBAFormat, Scene, ShaderMaterial, SRGBColorSpace, UnsignedByteType, Vector2, Vector4, WebGLRenderer, WebGLRenderTarget, type IUniform, type Texture,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BASE_ZONES, type PatternId, type SkinDef } from '../config/skins';
import { ZONES, ZONE_COUNT } from '../config/zones';
import { NOISE, PATTERNS } from './glsl';
import { GFX, makeGraphics } from './graphics';

export interface BakedMaps { normal: Texture; masks: Texture; id: Texture }
export interface SkinSet { id: string; albedo: Texture; orm: Texture; normal: Texture; rt: WebGLRenderTarget }

const FS_VERT = /* glsl */ `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;

const GEO_VERT = /* glsl */ `
uniform mat4 uRest; out vec3 vP; out vec3 vN;
void main(){ vP=(uRest*vec4(position,1.0)).xyz; vN=mat3(uRest)*normal; gl_Position=vec4(uv*2.0-1.0,0.0,1.0); }`;
const GEO_FRAG = /* glsl */ `
precision highp float; in vec3 vP; in vec3 vN; layout(location=0) out vec4 a; layout(location=1) out vec4 b;
void main(){ a=vec4(vP*4.0,1.0); b=vec4(normalize(vN),1.0); }`;
const DILATE_FRAG = /* glsl */ `
precision highp float; uniform sampler2D tA,tB; in vec2 vUv; layout(location=0) out vec4 a; layout(location=1) out vec4 b;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy), mx=textureSize(tA,0)-1; a=texelFetch(tA,p,0); b=texelFetch(tB,p,0);
  if(a.w<0.5){ vec4 sa=vec4(0), sb=vec4(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 q=clamp(p+ivec2(x,y),ivec2(0),mx); vec4 t=texelFetch(tA,q,0); if(t.w>0.5){ sa+=t; sb+=texelFetch(tB,q,0);} } if(sa.w>0.5){ a=sa/sa.w; b=vec4(normalize(sb.xyz+1e-6),1.0);} }
}`;

const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv;
uniform sampler2D tPos,tNrm,tDelta,tMask,tId,tGfx,tMark;
uniform vec3 uZC[${ZONE_COUNT}]; uniform vec4 uZM[${ZONE_COUNT}]; // шероховатость, металл, лак, доля узора
uniform vec3 uC0,uC1,uC2,uC3; uniform float uScale,uGloss,uSeed,uMarks;
${NOISE}
vec2 gfxUv(vec3 q, vec3 n){ float s=n.z>=0.0?1.0:-1.0; float x=q.x*s, x0=s>0.0?${GFX.x0.toFixed(1)}:${(-(GFX.x0 + GFX.w)).toFixed(1)}; float v=1.0-(q.y-(${GFX.y0.toFixed(1)}))/${GFX.h.toFixed(1)}; return vec2((x-x0)/${GFX.w.toFixed(1)}, clamp(v,0.002,0.998)*0.5+(s>0.0?0.0:0.5)); }
vec4 gfx(vec3 q, vec3 n){ return textureLod(tGfx,gfxUv(q,n),0.0); }
`;

const SKIN_FRAG = /* glsl */ `
${COMMON}
${PATTERNS}
layout(location=0) out vec4 oAlb; layout(location=1) out vec4 oOrm; layout(location=2) out vec4 oNrm;
void main(){
  vec4 P=texture(tPos,vUv);
  if(P.w<0.01){ oAlb=vec4(0); oOrm=vec4(1,.5,0,0); oNrm=vec4(vec3(128.0/255.0),1); return; }
  vec3 q=P.xyz/P.w*250.0, n=normalize(texture(tNrm,vUv).xyz);
  vec3 mk=texture(tMask,vUv).rgb; int z=int(texture(tId,vUv).r*255.0/20.0+0.5);
  vec3 zc=uZC[z]; vec4 zm=uZM[z];
  S s=S(zc,zm.x,zm.y,0.0,zm.z,vec3(0));
  vec3 w=q; if(z==2&&zm.w<0.99) woodBase(q,zc,s); else if(zm.y>0.5) metalBase(q,s); else { float g=vn(q*1.3); s.c*=.92+.14*g; s.r+=(g-.5)*.08; }
  if(zm.w>0.001){ S k=s; k.c=zc; k.r=zm.x; pat(q,n,mk,k); s.c=mix(s.c,k.c,zm.w); s.r=mix(s.r,k.r,zm.w); s.m=mix(s.m,k.m,zm.w); s.e=k.e*zm.w; s.coat=mix(s.coat,k.coat,zm.w); s.tilt=k.tilt*zm.w; }
  vec3 d=(texture(tDelta,vUv).xyz*255.0-128.0)/127.0;
  if(zm.w>0.05){
    vec3 t=normalize(abs(n.y)<0.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))), b=cross(n,t); const float e=0.35;
    float h0=relief(q,n), hx=relief(q+t*e,n), hy=relief(q+b*e,n); vec3 g=(t*(hx-h0)+b*(hy-h0))/e; d-=clamp(g,-1.1,1.1)*zm.w;
  }
  float mark=uMarks*step(float(z),0.5)*smoothstep(0.85,0.95,abs(n.z));
  if(mark>0.0){ float e=0.4; float m0=textureLod(tMark,gfxUv(q,n),0.0).r, mx=textureLod(tMark,gfxUv(q+vec3(e,0,0),n),0.0).r, my=textureLod(tMark,gfxUv(q+vec3(0,e,0),n),0.0).r;
    d+=vec3(mx-m0,my-m0,0)*.55*mark; float lum=dot(s.c,vec3(.3,.6,.1)); s.c=mix(s.c,lum>.12?s.c*.30:s.c*2.2+.05,m0*mark*.75); s.r=mix(s.r,.62,m0*mark*.7); s.e*=1.0-m0*mark; }
  d+=s.tilt; s.r=clamp(s.r-uGloss*.35,.03,1.0);
  s.c*=mix(1.0,.72,smoothstep(.45,1.0,mk.z)*.6); // лёгкая пыль во впадинах есть даже на новом
  oAlb=vec4(max(s.c,0.0),clamp(s.e,0.0,1.0)); oOrm=vec4(mk.g,s.r,clamp(s.m,0.0,1.0),clamp(s.coat,0.0,1.0)); oNrm=vec4((clamp(d,-1.0,1.0)*127.0+128.0)/255.0,1.0);
}`;

/** Порядок износа: в каждом канале порог, при котором тексель сдаётся. R края и пятна, G царапины, B ржавчина и грязь, A положение вдоль ствола. */
const WEAR_FRAG = /* glsl */ `
${COMMON}
layout(location=0) out vec4 o;
vec2 dom(vec3 q, vec3 n){ vec3 a=abs(n); if(a.y>a.z&&a.y>a.x) return vec2(q.x,q.z+300.0); if(a.x>a.z) return vec2(q.z+600.0,q.y); return vec2(q.x,q.y)+900.0*step(n.z,0.0); }
float scratches(vec2 p){
  // четыре слоя вдоль ствола (так винтовку кладут и задевают) и два слоя коротких поперечных
  float o=1.0;
  for(int L=0;L<6;L++){ float fl=float(L); bool along=L<4; vec2 sz=L<2?vec2(74.0,11.0):along?vec2(27.0,5.5):vec2(17.0,12.0); float an=along?(fl-1.5)*.13+.05:1.0+fl*.45; vec2 u=rot2(p,an)+fl*53.0; vec2 c=floor(u/sz), f=(fract(u/sz)-.5)*sz; vec3 h=h33(vec3(c,fl+2.0)), k=h33(vec3(c,fl+40.0));
    if(h.x>(along?.46:.24)) continue; f.y-=(h.y-.5)*sz.y*.6; f=rot2(f,(h.z-.5)*(along?.16:.5)); f.y+=sin(f.x*.07+h.y*6.0)*.9; float len=sz.x*(.10+.34*k.x*k.x); float t=clamp(abs(f.x)/len,0.0,1.0); float d=abs(f.y)+max(0.0,abs(f.x)-len)*1.5; float wd=.22*k.y*(1.0-t);
    float m=(1.0-smoothstep(wd*.3,wd+.80,d))*(1.0-.55*t); o=min(o,mix(1.0,.22+.74*k.z,m)); }
  return o;
}
void main(){
  vec4 P=texture(tPos,vUv); if(P.w<0.01){ o=vec4(1); return; }
  vec3 q=P.xyz/P.w*250.0, n=normalize(texture(tNrm,vUv).xyz), mk=texture(tMask,vUv).rgb;
  float a=fbm(q*.34,3), b=fbm(q*.050+20.0,4), c=fbm(q*.13+3.0,4);
  float e=1.14-clamp(mk.x*1.2,0.0,1.0)*(.36+.78*a); float fl=.80+(.655-b)*2.3+(.5-a)*.5+(1.0-mk.g)*.25;
  float r=min(e,fl); float s=scratches(dom(q,n))+(1.0-mk.g)*.15;
  float ru=1.16-mk.z*.42*(.5+c)-smoothstep(.50,.72,c)*.42-smoothstep(.95,.35,r)*.10;
  o=vec4(clamp(r,0.0,1.0),clamp(s,0.0,1.0),clamp(ru,0.0,1.0),(q.x+460.0)/930.0);
}`;

const lin = (hex: string) => new Color().setStyle(hex);

export class SkinBaker {
  readonly size: number;
  private gbuf!: WebGLRenderTarget;
  private quad = new FullScreenQuad();
  private mats = new Map<PatternId, ShaderMaterial>();
  private black: Texture;
  private shared: Record<string, IUniform>;
  wear!: WebGLRenderTarget;

  constructor(private renderer: WebGLRenderer, private maps: BakedMaps, marks: Texture, black: Texture, noise: Texture, size: number, private withMarks: boolean) {
    this.size = size;
    this.black = black;
    this.shared = { tPos: { value: null }, tNrm: { value: null }, tDelta: { value: maps.normal }, tMask: { value: maps.masks }, tId: { value: maps.id }, tMark: { value: marks }, tNoise: { value: noise } };
  }

  /** Карты позиций и нормалей в позе покоя плюс карта порядка износа. */
  init(meshes: { geometry: BufferGeometry; rest: Matrix4 }[]) {
    const mk = () => new WebGLRenderTarget(this.size, this.size, { count: 2, type: HalfFloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, generateMipmaps: false });
    let a = mk();
    let b = mk();
    const scene = new Scene();
    const cam = new OrthographicCamera();
    for (const m of meshes) {
      const mat = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: GEO_VERT, fragmentShader: GEO_FRAG, uniforms: { uRest: { value: m.rest } }, side: DoubleSide, depthTest: false, depthWrite: false, blending: NoBlending });
      const o = new Mesh(m.geometry, mat);
      o.frustumCulled = false;
      scene.add(o);
    }
    const r = this.renderer;
    const prev = r.getRenderTarget();
    const col = r.getClearColor(new Color());
    const alpha = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(a);
    r.clear(true, false, false);
    r.render(scene, cam);
    const dil = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: FS_VERT, fragmentShader: DILATE_FRAG, uniforms: { tA: { value: null }, tB: { value: null } }, depthTest: false, depthWrite: false, blending: NoBlending });
    for (let i = 0; i < 8; i++) {
      dil.uniforms.tA.value = a.textures[0];
      dil.uniforms.tB.value = a.textures[1];
      this.pass(dil, b);
      [a, b] = [b, a];
    }
    b.dispose();
    dil.dispose();
    scene.traverse((o) => { if (o instanceof Mesh) (o.material as ShaderMaterial).dispose(); });
    this.gbuf = a;
    this.shared.tPos.value = a.textures[0];
    this.shared.tNrm.value = a.textures[1];

    this.wear = new WebGLRenderTarget(this.size, this.size, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 4, colorSpace: NoColorSpace });
    const wm = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: FS_VERT, fragmentShader: WEAR_FRAG, uniforms: { ...this.shared, tGfx: { value: this.black } }, depthTest: false, depthWrite: false, blending: NoBlending });
    this.pass(wm, this.wear);
    wm.dispose();
    r.setRenderTarget(prev);
    r.setClearColor(col, alpha);
  }

  private pass(mat: ShaderMaterial, rt: WebGLRenderTarget) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(rt);
    this.quad.render(this.renderer);
  }

  private material(p: PatternId) {
    let m = this.mats.get(p);
    if (!m) {
      const u: Record<string, IUniform> = {
        ...this.shared, tGfx: { value: this.black }, uZC: { value: ZONES.map(() => new Color()) }, uZM: { value: ZONES.map(() => new Vector4()) }, uC0: { value: new Color() }, uC1: { value: new Color() },
        uC2: { value: new Color() }, uC3: { value: new Color() }, uScale: { value: 1 }, uGloss: { value: 0 }, uSeed: { value: 0 }, uMarks: { value: this.withMarks ? 1 : 0 },
      };
      m = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: FS_VERT, fragmentShader: SKIN_FRAG, uniforms: u, defines: { [`P_${p}`]: '' }, depthTest: false, depthWrite: false, blending: NoBlending });
      this.mats.set(p, m);
    }
    return m;
  }

  private ready = new Set<PatternId>();

  /** Собирает программу узора в фоне. Вызывается заранее, чтобы первый выбор скина не ждал компилятор. */
  async compile(p: PatternId) {
    if (this.ready.has(p)) return;
    const s = new Scene();
    s.add(new Mesh((this.quad as unknown as { _mesh: Mesh })._mesh.geometry, this.material(p)));
    // цвет выхода входит в ключ программы: без цели рендера собралась бы другая программа, а нужная компилировалась бы рывком
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.wear);
    const done = this.renderer.compileAsync(s, new OrthographicCamera());
    this.renderer.setRenderTarget(prev);
    await done.catch(() => undefined);
    this.ready.add(p);
  }

  /** tick: ожидание следующего кадра. Без него скин считается за один проход (миниатюры, загрузка). */
  async bake(skin: SkinDef, tick?: () => Promise<void>, cancelled?: () => boolean): Promise<SkinSet | null> {
    const r = this.renderer;
    const mat = this.material(skin.pattern);
    const u = mat.uniforms;
    const graphics = skin.gfx ? await makeGraphics(skin.gfx) : null;
    if (cancelled?.()) { graphics?.dispose(); return null; }
    if (tick) {
      await this.compile(skin.pattern);
      if (cancelled?.()) { graphics?.dispose(); return null; }
    }
    const rt = new WebGLRenderTarget(this.size, this.size, { count: 3, type: UnsignedByteType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 8 });
    rt.textures[0].colorSpace = SRGBColorSpace;
    for (const t of rt.textures) t.mipmapsAutoUpdate = false;
    const setUniforms = () => {
      u.tGfx.value = graphics ?? this.black;
      ZONES.forEach((z, i) => {
        const l = skin.zones[z] ?? BASE_ZONES[z];
        (u.uZC.value as Color[])[i].copy(lin(l.c));
        (u.uZM.value as Vector4[])[i].set(l.r, l.m, l.coat ?? 0, l.p ?? 0);
      });
      ['uC0', 'uC1', 'uC2', 'uC3'].forEach((k, i) => (u[k].value as Color).copy(lin(skin.colors[i])));
      u.uScale.value = 1 / skin.scale;
      u.uGloss.value = skin.gloss;
      u.uSeed.value = skin.seed;
    };
    const n = tick ? 12 : 1;
    const h = Math.ceil(this.size / n);
    for (let i = 0; i < n; i++) {
      if (cancelled?.()) { rt.dispose(); graphics?.dispose(); return null; }
      setUniforms();
      const prev = r.getRenderTarget();
      if (i === n - 1) for (const t of rt.textures) t.mipmapsAutoUpdate = true;
      rt.scissorTest = true;
      rt.scissor.set(0, i * h, this.size, h);
      this.pass(mat, rt);
      r.setRenderTarget(prev);
      if (tick) await tick();
    }
    rt.scissorTest = false;
    for (const t of rt.textures) t.mipmapsAutoUpdate = false;
    graphics?.dispose();
    return { id: skin.id, albedo: rt.textures[0], orm: rt.textures[1], normal: rt.textures[2], rt };
  }

  /** Обвесы красятся один раз: рабочие карты можно сразу отпустить. */
  freeWorkingSet() {
    this.gbuf.dispose();
    this.mats.forEach((m) => m.dispose());
    this.mats.clear();
    this.maps.normal.dispose();
    this.maps.masks.dispose();
  }

  get texel() { return new Vector2(1 / this.size, 1 / this.size); }
}
