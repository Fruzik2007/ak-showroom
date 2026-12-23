/** Тёмная студия: бесшовный фон, глянцевый пол с размытым отражением, софтбоксы и контровой свет. */
import {
  AdditiveBlending, BackSide, Color, GLSL3, Group, HalfFloatType, LinearFilter, Matrix4, Mesh, MeshStandardMaterial, NoBlending, PerspectiveCamera, Plane, PlaneGeometry, RectAreaLight, RGBAFormat, Scene, ShaderMaterial,
  SphereGeometry, SpotLight, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, CircleGeometry, type IUniform,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { QualityPreset } from '../core/quality';

export const FLOOR_Y = -0.262;

const BACKDROP = /* glsl */ `
uniform vec3 uTint; uniform float uPower;
vec3 backdrop(vec3 d){
  float y=d.y; float hz=exp(-abs(y+.02)*5.5); float up=smoothstep(-.1,.9,y);
  vec3 c=mix(vec3(.0125,.0140,.0170),vec3(.0030,.0033,.0040),up);
  float g=exp(-dot(vec2(d.x*.75,(y-.10)*1.5),vec2(d.x*.75,(y-.10)*1.5))*2.2);
  c+=mix(vec3(.030,.034,.042),uTint*.050,.42)*hz*(.35+.65*g); return c*uPower;
}`;

const BLUR = /* glsl */ `precision highp float; in vec2 vUv; layout(location=0) out vec4 o; uniform sampler2D tSrc; uniform vec2 uD;
void main(){ vec4 c=textureLod(tSrc,vUv,0.0)*.2270; c+=(textureLod(tSrc,vUv+uD*1.3846,0.0)+textureLod(tSrc,vUv-uD*1.3846,0.0))*.3162; c+=(textureLod(tSrc,vUv+uD*3.2308,0.0)+textureLod(tSrc,vUv-uD*3.2308,0.0))*.0703; o=c; }`;

export class Studio {
  readonly scene = new Scene();
  readonly lights: { light: RectAreaLight | SpotLight; base: number; delay: number }[] = [];
  readonly spot: SpotLight;
  readonly floor: Mesh;
  private backdrop: Mesh;
  private u: Record<string, IUniform>;
  private rt!: WebGLRenderTarget;
  private levels: WebGLRenderTarget[] = [];
  private tmp: WebGLRenderTarget[] = [];
  private cam = new PerspectiveCamera();
  private quad: FullScreenQuad;
  private blur: ShaderMaterial;
  private texMat = new Matrix4();
  /** Общая яркость студии 0..1: для включения света и затемнения в X-Ray. */
  power = 0;
  dim = 1;
  private clip = new Plane();
  private clip4 = new Vector4();

  constructor() {
    this.u = { uTint: { value: new Color('#6688aa') }, uPower: { value: 0 }, tR0: { value: null }, tR1: { value: null }, uTexMat: { value: this.texMat }, uRefl: { value: 1 } };
    this.backdrop = new Mesh(new SphereGeometry(20, 48, 24), new ShaderMaterial({
      side: BackSide, depthWrite: false, uniforms: { uTint: this.u.uTint, uPower: this.u.uPower },
      vertexShader: 'varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,1.0)).xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; ${BACKDROP} void main(){ gl_FragColor=vec4(backdrop(normalize(vD)),1.0); }`,
    }));
    this.backdrop.renderOrder = -10;
    this.scene.add(this.backdrop);

    const fm = new MeshStandardMaterial({ color: '#16181c', roughness: 0.42, metalness: 0, envMapIntensity: 0.10 });
    fm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uTexMat; varying vec4 vRp; varying vec3 vWp;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 wpz=modelMatrix*vec4(transformed,1.0); vWp=wpz.xyz; vRp=uTexMat*wpz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
        ${BACKDROP}
        uniform sampler2D tR0,tR1; uniform float uRefl; varying vec4 vRp; varying vec3 vWp;
        float fh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float fn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.0-2.0*f); return mix(mix(fh(i),fh(i+vec2(1,0)),f.x),mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x),f.y); }
        float fbmf(vec2 p){ return fn(p)*.5+fn(p*2.1+7.0)*.28+fn(p*4.3+3.0)*.22; }`)
        .replace('#include <roughnessmap_fragment>', 'float smg=fbmf(vWp.xz*5.0); float roughnessFactor=roughness+.22*(smg-.5);')
        .replace('#include <opaque_fragment>', /* glsl */ `
          vec3 vd=normalize(vWp-cameraPosition); float dist=length(vWp.xz); float fr=.10+.90*pow(1.0-saturate(-vd.y),3.2);
          vec2 ruv=vRp.xy/vRp.w+(vec2(fn(vWp.xz*34.0),fn(vWp.xz*34.0+40.0))-.5)*.0035; float br=smoothstep(.30,.72,smg);
          vec4 r0=texture2D(tR0,ruv), r1=texture2D(tR1,ruv); vec4 rr=mix(r0,r1,.35+.5*br); float fade=exp(-dist*.95);
          // пол отражает фон, а поверх него саму винтовку: так у горизонта нет ступеньки
          vec3 sky=backdrop(vec3(vd.x,abs(vd.y),vd.z)); vec3 refl=sky*(1.0-clamp(rr.a,0.0,1.0)*fade)+rr.rgb*fade;
          outgoingLight=reflectedLight.directDiffuse*1.9*exp(-dist*1.0)+vec3(.0022,.0025,.0030)*uPower+refl*fr*uRefl*1.25; outgoingLight=mix(outgoingLight,backdrop(vd),smoothstep(1.2,5.2,dist));
          #include <opaque_fragment>`);
    };
    this.floor = new Mesh(new CircleGeometry(14, 96), fm);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = FLOOR_Y;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    const rect = (p: [number, number, number], w: number, h: number, c: string, i: number, delay: number) => {
      const l = new RectAreaLight(c, 0, w, h);
      l.position.set(...p);
      l.lookAt(0, 0, 0);
      this.scene.add(l);
      this.lights.push({ light: l, base: i, delay });
    };
    rect([0.25, 1.15, 0.95], 1.5, 0.35, '#fff3e2', 7.5, 0.35);
    rect([-0.9, 0.55, 1.35], 0.5, 0.9, '#dbe8ff', 2.4, 0.7);
    rect([0.2, 0.9, -1.25], 1.4, 0.3, '#eaf1ff', 4.0, 0.9);

    const spot = (p: [number, number, number], c: string, i: number, ang: number, pen: number, delay: number) => {
      const l = new SpotLight(c, 0, 0, ang, pen, 2);
      l.position.set(...p);
      l.target.position.set(0, -0.05, 0);
      this.scene.add(l, l.target);
      this.lights.push({ light: l, base: i, delay });
      return l;
    };
    this.spot = spot([0.45, 1.75, 0.75], '#fff0dd', 9, 0.52, 0.9, 0);
    this.spot.castShadow = true;
    this.spot.shadow.camera.near = 0.8;
    this.spot.shadow.camera.far = 3.4;
    this.spot.shadow.bias = -0.0004;
    this.spot.shadow.normalBias = 0.0016;
    this.spot.shadow.radius = 5;
    this.spot.shadow.autoUpdate = false;
    spot([-1.55, 0.75, -1.35], '#7fb2ff', 13, 0.6, 0.8, 1.05);
    spot([1.75, 0.65, -1.15], '#ffb27d', 11, 0.6, 0.8, 1.25);

    this.blur = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: BLUR, uniforms: { tSrc: { value: null }, uD: { value: new Vector2() } }, depthTest: false, depthWrite: false, blending: NoBlending });
    this.quad = new FullScreenQuad(this.blur);
  }

  setTint(c: Color) { (this.u.uTint.value as Color).copy(c); }

  resize(w: number, h: number, q: QualityPreset) {
    for (const t of [this.rt, ...this.levels, ...this.tmp]) t?.dispose();
    const mk = (s: number, depth: boolean) => new WebGLRenderTarget(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s)), { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: depth });
    this.rt = mk(q.reflection, true);
    this.levels = [mk(q.reflection * 0.5, false), mk(q.reflection * 0.25, false)];
    this.tmp = [mk(q.reflection * 0.5, false), mk(q.reflection * 0.25, false)];
    this.u.tR0.value = this.levels[0].texture;
    this.u.tR1.value = this.levels[1].texture;
    this.spot.shadow.mapSize.set(q.shadow, q.shadow);
    this.spot.shadow.map?.dispose();
    this.spot.shadow.map = null;
    this.spot.shadow.needsUpdate = true;
  }

  /** t: секунды с начала включения. Свет загорается по очереди. */
  setIgnition(t: number) {
    let all = 0;
    for (const l of this.lights) {
      const k = Math.min(1, Math.max(0, (t - l.delay) / 0.55));
      const flick = k > 0 && k < 1 ? 0.75 + 0.25 * Math.sin(k * 38) : 1;
      l.light.intensity = l.base * k * k * flick * this.dim;
      all += k;
    }
    this.power = all / this.lights.length;
    this.u.uPower.value = (0.15 + 0.85 * this.power) * (0.35 + 0.65 * this.dim);
  }

  /** Плоское отражение: сцена без пола и фона из зеркальной камеры, затем два уровня размытия. */
  renderReflection(r: WebGLRenderer, camera: PerspectiveCamera) {
    const c = this.cam;
    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld);
    if (eye.y <= FLOOR_Y + 0.002) return;
    const fwd = new Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    const up = new Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
    c.position.set(eye.x, 2 * FLOOR_Y - eye.y, eye.z);
    c.up.set(up.x, -up.y, up.z);
    c.lookAt(c.position.x + fwd.x, c.position.y - fwd.y, c.position.z + fwd.z);
    c.near = camera.near;
    c.far = camera.far;
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // отсекаем всё, что ниже пола
    this.clip.setFromNormalAndCoplanarPoint(new Vector3(0, 1, 0), new Vector3(0, FLOOR_Y, 0)).applyMatrix4(c.matrixWorldInverse);
    const cp = this.clip4.set(this.clip.normal.x, this.clip.normal.y, this.clip.normal.z, this.clip.constant);
    const p = c.projectionMatrix.elements;
    const qv = new Vector4((Math.sign(cp.x) + p[8]) / p[0], (Math.sign(cp.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    cp.multiplyScalar(2 / cp.dot(qv));
    p[2] = cp.x; p[6] = cp.y; p[10] = cp.z + 1; p[14] = cp.w;

    this.floor.visible = this.backdrop.visible = false;
    const au = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    const a = r.getClearAlpha();
    r.setClearAlpha(0);
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.scene, c);
    r.setClearAlpha(a);
    r.shadowMap.autoUpdate = au;
    this.floor.visible = this.backdrop.visible = true;
    let src = this.rt;
    for (let i = 0; i < 2; i++) {
      const L = this.levels[i];
      const T = this.tmp[i];
      for (let k = 0; k < (i ? 2 : 1); k++) {
        this.blur.uniforms.tSrc.value = src.texture;
        this.blur.uniforms.uD.value.set(1 / T.width, 0);
        r.setRenderTarget(T);
        this.quad.render(r);
        this.blur.uniforms.tSrc.value = T.texture;
        this.blur.uniforms.uD.value.set(0, 1 / L.height);
        r.setRenderTarget(L);
        this.quad.render(r);
        src = L;
      }
    }
    r.setRenderTarget(null);
  }
}

/** Точка лазера и прочие светящиеся метки. */
export function glowSprite(color: string, size: number) {
  const g = new Group();
  const m = new Mesh(new PlaneGeometry(size, size), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { c: { value: new Color(color) }, k: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u=uv*2.0-1.0; vec4 p=modelViewMatrix*vec4(0,0,0,1); float s=length(modelMatrix[0].xyz); p.xy+=position.xy*s; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float k; void main(){ float d=length(u); float a=exp(-d*d*22.0)*4.0+exp(-d*d*4.0)*.25; a*=smoothstep(1.0,.6,d); gl_FragColor=vec4(c*a*k,1.0); }',
  }));
  g.add(m);
  return { group: g, material: m.material as ShaderMaterial };
}
