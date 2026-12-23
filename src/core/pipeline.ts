/**
 * Цепочка кадра: сцена (HalfFloat + MSAA) -> GTAO по глубине -> слабый bloom -> сборка в линейном цвете -> OutputPass.
 * В r188 нет GTAOPass для WebGL, поэтому GTAO свой: нормали восстанавливаются из глубины и лишнего прохода сцены нет.
 */
import {
  Camera, Color, DepthTexture, GLSL3, HalfFloatType, LinearFilter, Matrix4, NearestFilter, NoBlending, PerspectiveCamera, RedFormat, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, UnsignedIntType,
  Vector2, WebGLRenderer, WebGLRenderTarget, type Texture,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { QualityPreset } from './quality';

const VERT = /* glsl */ `out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;
const fs = (fragmentShader: string, uniforms: Record<string, unknown>) =>
  new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: `precision highp float; precision highp sampler2D; in vec2 vUv; layout(location=0) out vec4 o;\n${fragmentShader}`, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, blending: NoBlending });

const GTAO = /* glsl */ `
uniform sampler2D tDepth; uniform mat4 uInv,uProj; uniform vec2 uRes; uniform float uRadius,uFar;
vec3 vp(vec2 uv){ float d=textureLod(tDepth,uv,0.0).r; vec4 p=uInv*vec4(vec3(uv,d)*2.0-1.0,1.0); return p.xyz/p.w; }
void main(){
  float d0=textureLod(tDepth,vUv,0.0).r; if(d0>=0.99999){ o=vec4(1); return; }
  vec3 P=vp(vUv); if(-P.z>uFar){ o=vec4(1); return; }
  vec2 px=1.0/uRes; vec3 l=vp(vUv-vec2(px.x,0)), r=vp(vUv+vec2(px.x,0)), b=vp(vUv-vec2(0,px.y)), t=vp(vUv+vec2(0,px.y));
  vec3 dx=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P, dy=abs(b.z-P.z)<abs(t.z-P.z)?P-b:t-P; vec3 N=normalize(cross(dx,dy)); vec3 V=normalize(-P);
  float rs=uRadius*uProj[1][1]*.5/-P.z; rs=min(rs,.18); if(rs*uRes.y<1.5){ o=vec4(1); return; }
  ivec2 c=ivec2(gl_FragCoord.xy)&3; float nz=float((c.x*4+c.y*7+((c.x^c.y)<<1))&15)/16.0; float jt=fract(nz*7.31+.37);
  float vis=0.0; const int SL=3, ST=5; float asp=uRes.y/uRes.x;
  for(int s=0;s<SL;s++){
    float phi=(float(s)+nz)*3.14159265/float(SL); vec2 om=vec2(cos(phi),sin(phi)); vec3 dv=vec3(om,0.0); vec3 od=dv-dot(dv,V)*V; vec3 ax=normalize(cross(dv,V)); vec3 pn=N-ax*dot(N,ax); float pl=length(pn)+1e-5;
    float sg=sign(dot(od,pn)); float n=sg*acos(clamp(dot(pn,V)/pl,-1.0,1.0)); float h[2]; h[0]=-1.0; h[1]=-1.0;
    for(int k=0;k<2;k++){ float dir=k==0?-1.0:1.0; for(int i=0;i<ST;i++){ float f=(float(i)+jt)/float(ST); f=f*f+.012; vec2 uv=vUv+dir*om*vec2(asp,1.0)*rs*f; if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) break; vec3 D=vp(uv)-P; float L=length(D); float cs=dot(D/L,V); float fall=clamp(1.0-L/uRadius,0.0,1.0); h[k]=max(h[k],mix(-1.0,cs,sqrt(fall))); } }
    float h0=n+max(-acos(h[0])-n,-1.5708), h1=n+min(acos(h[1])-n,1.5708); float sn=sin(n), cn=cos(n);
    vis+=pl*((cn+2.0*h0*sn-cos(2.0*h0-n))+(cn+2.0*h1*sn-cos(2.0*h1-n)))*.25;
  }
  o=vec4(clamp(vis/float(SL),0.0,1.0),0,0,1);
}`;
const AOBLUR = /* glsl */ `
uniform sampler2D tAo,tDepth; uniform vec2 uTexel; uniform vec2 uNF; float lz(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
void main(){ float c=lz(textureLod(tDepth,vUv,0.0).r), s=0.0, w=0.0; for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){ vec2 uv=vUv+(vec2(x,y)+.5)*uTexel; float z=lz(textureLod(tDepth,uv,0.0).r); float k=exp(-abs(z-c)/(c*.012+1e-4)); s+=textureLod(tAo,uv,0.0).r*k; w+=k; } o=vec4(w>1e-3?s/w:textureLod(tAo,vUv,0.0).r,0,0,1); }`;
const DOWN = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThr;
vec3 g(vec2 d){ vec3 c=textureLod(tSrc,vUv+d*uTexel,0.0).rgb; if(!(c.r+c.g+c.b<1e6)) c=vec3(0.0); c=min(c,vec3(40.0)); if(uThr>0.0){ float l=max(c.r,max(c.g,c.b)); float s=clamp(l-uThr+.35,0.0,.7); s=s*s/1.4; c*=max(s,l-uThr)/max(l,1e-4); c/=1.0+max(c.r,max(c.g,c.b))*.06; } return c; }
void main(){ vec3 c=g(vec2(0))*4.0+g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)); o=vec4(c/8.0,1.0); }`;
const UP = /* glsl */ `
uniform sampler2D tSrc,tAdd; uniform vec2 uTexel; uniform float uMix;
void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(2.0-abs(float(x)))*(2.0-abs(float(y))); c+=textureLod(tSrc,vUv+vec2(x,y)*uTexel,0.0).rgb*w; } o=vec4(textureLod(tAdd,vUv,0.0).rgb+c/16.0*uMix,1.0); }`;
const COMPOSE = /* glsl */ `
uniform sampler2D tCol,tAo,tBloom; uniform float uAo,uBloom,uVig,uFade,uAsp,uSeed,uFlash;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 c=textureLod(tCol,vUv,0.0).rgb; if(!(c.r+c.g+c.b<1e6)) c=vec3(0.0); float l=dot(c,vec3(.3,.6,.1)); float ao=mix(1.0,textureLod(tAo,vUv,0.0).r,uAo*(1.0-smoothstep(.9,2.5,l))); c*=ao; c+=textureLod(tBloom,vUv,0.0).rgb*uBloom;
  vec2 q=(vUv-.5)*vec2(uAsp,1.0)/max(1.0,uAsp*.62); c*=mix(1.0,1.0-smoothstep(.35,1.05,length(q)),uVig); c+=uFlash; c*=uFade;
  float n=h(gl_FragCoord.xy+uSeed)+h(gl_FragCoord.xy+uSeed+71.7)-1.0; c+=n*(.0009+sqrt(max(l,0.0))*.0028); // дизеринг против полос на тёмном фоне
  o=vec4(max(c,0.0),1.0);
}`;

export interface FrameLook { ao: number; aoRadius: number; aoFar: number; bloom: number; threshold: number; vignette: number; fade: number; flash: number }

export class Pipeline {
  readonly look: FrameLook = { ao: 0.9, aoRadius: 0.045, aoFar: 40, bloom: 0.16, threshold: 1.6, vignette: 0.32, fade: 1, flash: 0 };
  private scene!: WebGLRenderTarget;
  get target() { return this.scene; }
  private ao!: WebGLRenderTarget;
  private aoB!: WebGLRenderTarget;
  private comp!: WebGLRenderTarget;
  private mips: WebGLRenderTarget[] = [];
  private ups: WebGLRenderTarget[] = [];
  private quad = new FullScreenQuad();
  private output = new OutputPass();
  private mGtao = fs(GTAO, { tDepth: null, uInv: new Matrix4(), uProj: new Matrix4(), uRes: new Vector2(), uRadius: 0.05, uFar: 40 });
  private mBlur = fs(AOBLUR, { tAo: null, tDepth: null, uTexel: new Vector2(), uNF: new Vector2() });
  private mDown = fs(DOWN, { tSrc: null, uTexel: new Vector2(), uThr: 0 });
  private mUp = fs(UP, { tSrc: null, tAdd: null, uTexel: new Vector2(), uMix: 1 });
  private mComp = fs(COMPOSE, { tCol: null, tAo: null, tBloom: null, uAo: 1, uBloom: 0, uVig: 0, uFade: 1, uAsp: 1, uSeed: 0, uFlash: 0 });
  private white: WebGLRenderTarget;
  private blackRT: WebGLRenderTarget;
  private w = 0;
  private h = 0;

  constructor(private r: WebGLRenderer, private q: QualityPreset) {
    const one = (c: number) => { const t = new WebGLRenderTarget(1, 1); const k = r.getClearColor(new Color()); const a = r.getClearAlpha(); r.setRenderTarget(t); r.setClearColor(c, 1); r.clear(); r.setRenderTarget(null); r.setClearColor(k, a); return t; };
    this.white = one(0xffffff);
    this.blackRT = one(0x000000);
  }

  setQuality(q: QualityPreset) { this.q = q; if (this.w) this.resize(this.w, this.h, true); }

  resize(w: number, h: number, force = false) {
    if (!force && w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.free();
    const rt = (W: number, H: number, o = {}) => new WebGLRenderTarget(Math.max(1, Math.round(W)), Math.max(1, Math.round(H)), { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...o });
    const depth = new DepthTexture(w, h, UnsignedIntType);
    depth.minFilter = depth.magFilter = NearestFilter;
    this.scene = rt(w, h, { samples: this.q.msaa, depthBuffer: true, depthTexture: depth });
    const s = this.q.aoScale;
    this.ao = rt(w * s, h * s, { type: UnsignedByteType, format: RedFormat });
    this.aoB = rt(w * s, h * s, { type: UnsignedByteType, format: RedFormat });
    this.comp = rt(w, h);
    let W = w / 2;
    let H = h / 2;
    for (let i = 0; i < 6 && Math.min(W, H) > 8; i++, W /= 2, H /= 2) {
      this.mips.push(rt(W, H));
      this.ups.push(rt(W, H));
    }
  }

  private free() {
    for (const t of [this.scene, this.ao, this.aoB, this.comp, ...this.mips, ...this.ups]) t?.dispose();
    this.scene?.depthTexture?.dispose();
    this.mips = [];
    this.ups = [];
  }

  private pass(m: ShaderMaterial, t: WebGLRenderTarget) {
    this.quad.material = m;
    this.r.setRenderTarget(t);
    this.quad.render(this.r);
  }

  render(scene: Scene, camera: Camera, target: WebGLRenderTarget | null = null) {
    const { r, q, look } = this;
    r.setRenderTarget(this.scene);
    r.clear();
    r.render(scene, camera);
    const cam = camera as PerspectiveCamera;
    let ao: Texture = this.white.texture;
    if (q.ao && look.ao > 0.01) {
      const u = this.mGtao.uniforms;
      u.tDepth.value = this.scene.depthTexture;
      u.uInv.value.copy(cam.projectionMatrixInverse);
      u.uProj.value.copy(cam.projectionMatrix);
      u.uRes.value.set(this.ao.width, this.ao.height);
      u.uRadius.value = look.aoRadius;
      u.uFar.value = look.aoFar;
      this.pass(this.mGtao, this.ao);
      const b = this.mBlur.uniforms;
      b.tAo.value = this.ao.texture;
      b.tDepth.value = this.scene.depthTexture;
      b.uTexel.value.set(1 / this.ao.width, 1 / this.ao.height);
      b.uNF.value.set(cam.near, cam.far);
      this.pass(this.mBlur, this.aoB);
      ao = this.aoB.texture;
    }
    let bloom: Texture = this.blackRT.texture;
    if (q.bloom && this.mips.length > 1) {
      let src: WebGLRenderTarget = this.scene;
      this.mips.forEach((m, i) => {
        const u = this.mDown.uniforms;
        u.tSrc.value = src.texture;
        u.uTexel.value.set(1 / src.width, 1 / src.height);
        u.uThr.value = i === 0 ? look.threshold : 0;
        this.pass(this.mDown, m);
        src = m;
      });
      let prev = this.mips[this.mips.length - 1];
      for (let i = this.mips.length - 2; i >= 0; i--) {
        const u = this.mUp.uniforms;
        u.tSrc.value = prev.texture;
        u.tAdd.value = this.mips[i].texture;
        u.uTexel.value.set(1 / prev.width, 1 / prev.height);
        u.uMix.value = 0.92;
        this.pass(this.mUp, this.ups[i]);
        prev = this.ups[i];
      }
      bloom = prev.texture;
    }
    const c = this.mComp.uniforms;
    c.tCol.value = this.scene.texture;
    c.tAo.value = ao;
    c.tBloom.value = bloom;
    c.uAo.value = look.ao;
    c.uBloom.value = look.bloom;
    c.uVig.value = look.vignette;
    c.uFade.value = look.fade;
    c.uFlash.value = look.flash;
    c.uAsp.value = this.w / this.h;
    c.uSeed.value = (c.uSeed.value + 17.13) % 512;
    this.pass(this.mComp, this.comp);
    this.output.renderToScreen = target === null;
    this.output.render(r, target!, this.comp, 0, false);
    r.setRenderTarget(null);
  }
}
