/** Вспышка, свет, гильзы, дым, следы попаданий. Все объекты созданы заранее и берутся из пулов. */
import {
  AdditiveBlending, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, NormalBlending, PlaneGeometry, PointLight, Quaternion, ShaderMaterial, Vector3, type Object3D,
} from 'three';
import { FIRE_CFG } from '../config/fire';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const HIDE = new Matrix4().makeScale(0, 0, 0);

interface Shell { p: Vector3; v: Vector3; q: Quaternion; w: Vector3; life: number; bounces: number; rest: boolean; fade: number }
interface Puff { p: Vector3; v: Vector3; t: number; ttl: number; size: number; grow: number; seed: number; k: number }

const FLASH_VERT = /* glsl */ `varying vec2 u; uniform float uFace; void main(){ u=uv*2.0-1.0; vec4 mv; if(uFace>.5){ mv=modelViewMatrix*vec4(0.0,0.0,0.0,1.0); mv.xy+=position.xy*length(modelMatrix[0].xyz); } else mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; }`;
const FLASH_FRAG = /* glsl */ `varying vec2 u; uniform float uSeed,uK,uFace,uSide;
void main(){ vec3 hot=vec3(16.0,11.0,5.5), mid=vec3(9.0,3.4,.55); float f=0.0, core=0.0;
  if(uFace>.5){ float r=length(u), a=atan(u.y,u.x)+uSeed; float n=sin(a*3.0+uSeed*3.0)*.42+sin(a*5.0-uSeed*7.0)*.34+sin(a*11.0+uSeed*5.0)*.24; float lobe=.26+.66*max(n,0.0); f=smoothstep(lobe,lobe*.12,r); core=exp(-r*r*30.0); }
  else { float x=u.x*.5+.5, y=abs(u.y); float n=sin(x*17.0+uSeed*9.0)*.10+sin(x*31.0-uSeed*5.0)*.06; float w=(.10+.55*pow(x,.55)*(1.0-x))*(1.0+n*2.0); f=smoothstep(w,w*.15,y)*smoothstep(0.0,.05,x)*smoothstep(1.0,.55,x); core=exp(-y*y*90.0)*smoothstep(.62,0.0,x);
    float side=smoothstep(.10,.0,abs(x-.13-y*.10))*smoothstep(1.0,.3,y)*uSide; f=max(f,side); }
  vec3 c=mix(mid,hot,clamp(core+f*f*.35,0.0,1.0))*(f*f+core); gl_FragColor=vec4(c*uK,1.0); }`;

const PUFF_VERT = /* glsl */ `attribute vec3 aP; varying vec2 u; varying vec3 d; void main(){ u=uv*2.0-1.0; d=aP; vec4 mv=viewMatrix*modelMatrix*vec4(instanceMatrix[3].xyz,1.0); float c=cos(aP.z*6.28), s=sin(aP.z*6.28); mv.xy+=mat2(c,s,-s,c)*position.xy*aP.y; gl_Position=projectionMatrix*mv; }`;
const PUFF_FRAG = /* glsl */ `varying vec2 u; varying vec3 d; uniform vec3 uCol;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ float r=length(u); vec2 q=u*1.6+d.z*37.0; float k=n(q*1.3)*.55+n(q*2.9)*.3+n(q*6.1)*.15; float a=smoothstep(1.0,.15,r+(.5-k)*.7)*d.x; gl_FragColor=vec4(uCol*(.7+.5*k),a); }`;

const HOLE_VERT = /* glsl */ `varying vec2 u; varying float s; void main(){ u=uv*2.0-1.0; s=fract(instanceMatrix[3].y*91.7+instanceMatrix[3].z*37.3); gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`;
const HOLE_FRAG = /* glsl */ `varying vec2 u; varying float s; void main(){ float a=atan(u.y,u.x), r=length(u)*(1.0+.10*sin(a*5.0+s*20.0)+.07*sin(a*9.0-s*31.0)); float hole=1.0-smoothstep(.40,.48,r); float rim=smoothstep(.40,.50,r)*(1.0-smoothstep(.55,.95,r)); vec3 c=mix(vec3(.30,.28,.25),vec3(.004),hole); gl_FragColor=vec4(c,max(hole,rim*.75)); }`;

export class Effects {
  /** Мировые координаты: гильзы, дым, дырки. Переезжает между сценами. */
  readonly group = new Group();
  /** Локальные координаты оружия: вспышка и её свет. */
  readonly muzzle = new Group();
  readonly light = new PointLight('#ffb35c', 0, 0, 2);
  floorY = 0;
  /** Верхняя грань стола в тире или null. */
  lightPower = 9;
  calm = false;
  onRing: (speed: number, p: Vector3) => void = () => undefined;

  private shells: Shell[] = [];
  private shellMesh: InstancedMesh;
  private si = 0;
  private puffs: Puff[] = [];
  private puffMesh: InstancedMesh;
  private puffAttr: InstancedBufferAttribute;
  private pi = 0;
  private holeMesh: InstancedMesh;
  private hi = 0;
  private flashes: { mesh: Mesh; mat: ShaderMaterial }[] = [];
  private flashT = 0;
  private flashLen = 1;
  private flashK = 1;
  private m = new Matrix4();
  private one = new Vector3(1, 1, 1);
  private tmp = new Vector3();
  private dq = new Quaternion();
  private X = new Vector3(1, 0, 0);

  constructor(shell: BufferGeometry) {
    this.shellMesh = new InstancedMesh(shell, new MeshStandardMaterial({ color: '#d39a45', metalness: 1, roughness: 0.24 }), FIRE_CFG.shells);
    this.shellMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.shellMesh.frustumCulled = false;
    this.shellMesh.castShadow = true;
    for (let i = 0; i < FIRE_CFG.shells; i++) {
      this.shells.push({ p: new Vector3(), v: new Vector3(), q: new Quaternion(), w: new Vector3(), life: 0, bounces: 0, rest: true, fade: 0 });
      this.shellMesh.setMatrixAt(i, HIDE);
    }
    const pg = new PlaneGeometry(1, 1);
    this.puffAttr = new InstancedBufferAttribute(new Float32Array(FIRE_CFG.smoke * 3), 3);
    this.puffAttr.setUsage(DynamicDrawUsage);
    pg.setAttribute('aP', this.puffAttr);
    this.puffMesh = new InstancedMesh(pg, new ShaderMaterial({ vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG, transparent: true, depthWrite: false, blending: NormalBlending, uniforms: { uCol: { value: new Color(0.20, 0.205, 0.215) } } }), FIRE_CFG.smoke);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.renderOrder = 8;
    this.puffMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let i = 0; i < FIRE_CFG.smoke; i++) this.puffs.push({ p: new Vector3(), v: new Vector3(), t: 1, ttl: 1, size: 0, grow: 0, seed: 0, k: 0 });
    this.holeMesh = new InstancedMesh(new PlaneGeometry(1, 1), new ShaderMaterial({ vertexShader: HOLE_VERT, fragmentShader: HOLE_FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), FIRE_CFG.holes);
    this.holeMesh.frustumCulled = false;
    this.holeMesh.renderOrder = 2;
    this.clearHoles();
    this.group.add(this.shellMesh, this.puffMesh, this.holeMesh);

    for (let i = 0; i < 3; i++) {
      const face = i === 0;
      const mat = new ShaderMaterial({ vertexShader: FLASH_VERT, fragmentShader: FLASH_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2, uniforms: { uSeed: { value: 0 }, uK: { value: 0 }, uFace: { value: face ? 1 : 0 }, uSide: { value: 0 } } });
      const g = new PlaneGeometry(1, 1);
      if (!face) g.translate(0.5, 0, 0);
      const mesh = new Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 9;
      this.flashes.push({ mesh, mat });
      this.muzzle.add(mesh);
    }
    this.muzzle.add(this.light);
    this.light.position.set(0.05, 0.015, 0);
  }

  /** Материалы для предварительной компиляции видны только на время compileAsync. */
  prime(on: boolean) { for (const f of this.flashes) f.mesh.visible = on; }

  flash(suppressed: boolean, brake: boolean) {
    const k = (suppressed ? 0.10 : 1) * (this.calm ? 0.22 : 1);
    this.flashT = this.flashLen = suppressed ? FIRE_CFG.flashSuppressed : FIRE_CFG.flash;
    this.flashK = k;
    const n = suppressed ? 1 : Math.random() < 0.6 ? 3 : 2; // 2–3 случайных спрайта на выстрел
    this.flashes.forEach(({ mesh, mat }, i) => {
      mesh.visible = i < n;
      mat.uniforms.uSeed.value = Math.random() * 6.28;
      mat.uniforms.uSide.value = brake ? 1 : 0;
      if (i === 0) mesh.scale.setScalar((suppressed ? 0.05 : rnd(0.17, 0.26)) * (this.calm ? 0.6 : 1));
      else { mesh.scale.set(rnd(0.16, 0.30), rnd(0.10, 0.16) * (brake ? 1.5 : 1), 1); mesh.rotation.x = Math.random() * 3.14 + i * 1.57; }
    });
  }

  eject(p: Vector3, q: Quaternion) {
    const s = this.shells[this.si];
    this.si = (this.si + 1) % this.shells.length;
    s.p.copy(p);
    s.v.set(rnd(-0.75, -0.1), rnd(1.15, 1.75), rnd(1.3, 2.0)).applyQuaternion(q);
    s.w.set(rnd(-12, 12), rnd(14, 34), rnd(-16, 16));
    s.q.copy(q);
    s.life = 0.001;
    s.bounces = 0;
    s.rest = false;
    s.fade = 1;
  }

  puff(p: Vector3, dir: Vector3, size: number, k: number) {
    const s = this.puffs[this.pi];
    this.pi = (this.pi + 1) % this.puffs.length;
    s.p.copy(p);
    s.v.copy(dir).multiplyScalar(rnd(0.25, 0.7)).add(this.tmp.set(rnd(-0.05, 0.05), rnd(0.04, 0.14), rnd(-0.05, 0.05)));
    s.t = 0;
    s.ttl = rnd(0.9, 1.7);
    s.size = size * rnd(0.7, 1.2);
    s.grow = rnd(1.6, 2.8);
    s.seed = Math.random();
    s.k = k;
  }

  /** Отметина на плоскости, развёрнутой к стрелку (нормаль −X). */
  hole(p: Vector3, size: number) {
    this.dq.setFromAxisAngle(this.tmp.set(0, 1, 0), -Math.PI / 2);
    this.m.compose(p, this.dq, this.tmp.set(size, size, 1));
    this.holeMesh.setMatrixAt(this.hi, this.m);
    this.hi = (this.hi + 1) % FIRE_CFG.holes;
    this.holeMesh.instanceMatrix.needsUpdate = true;
  }

  clearHoles() {
    for (let i = 0; i < FIRE_CFG.holes; i++) this.holeMesh.setMatrixAt(i, HIDE);
    this.holeMesh.instanceMatrix.needsUpdate = true;
    this.hi = 0;
  }

  /** Убирает гильзы плавно, когда стрельба закончилась. */
  dismiss = false;

  attachTo(scene: Object3D, floorY: number, light: number) {
    scene.add(this.group);
    this.floorY = floorY;
    this.lightPower = light;
    this.clear();
  }

  clear() {
    for (let i = 0; i < this.shells.length; i++) { const s = this.shells[i]; s.rest = true; s.life = 0; s.fade = 0; this.shellMesh.setMatrixAt(i, HIDE); }
    this.shellMesh.instanceMatrix.needsUpdate = true;
    for (const p of this.puffs) p.t = p.ttl;
    this.clearHoles();
    this.flashT = 0;
  }

  /** Возвращает true, пока есть движение. */
  update(dt: number): { busy: boolean; shells: boolean } {
    let busy = false;
    let moved = false;
    if (this.flashT > 0 || this.light.intensity > 0) {
      this.flashT -= dt;
      const k = Math.max(0, this.flashT / this.flashLen);
      for (const f of this.flashes) { f.mat.uniforms.uK.value = this.flashK * (0.35 + 0.65 * k); if (k <= 0) f.mesh.visible = false; }
      this.light.intensity = this.lightPower * this.flashK * Math.sqrt(k);
      busy = true;
    }
    const G = FIRE_CFG.gravity;
    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i];
      if (s.life <= 0) continue;
      if (this.dismiss) s.fade = Math.max(0, s.fade - dt * 1.6);
      if (s.rest && s.fade === 1) continue;
      if (!s.rest) {
        s.life += dt;
        const n = Math.max(1, Math.ceil(dt / 0.008));
        const h = dt / n;
        for (let k = 0; k < n; k++) {
          s.v.y -= G * h;
          s.p.addScaledVector(s.v, h);
          this.dq.set(s.w.x * h * 0.5, s.w.y * h * 0.5, s.w.z * h * 0.5, 1).normalize();
          s.q.multiply(this.dq).normalize();
          const low = this.floorY + 0.0056;
          if (s.p.y < low && s.v.y < 0) {
            const hit = -s.v.y;
            s.p.y = low;
            s.v.y = hit * rnd(0.28, 0.42);
            s.v.x = s.v.x * 0.62 + rnd(-0.12, 0.12);
            s.v.z = s.v.z * 0.62 + rnd(-0.12, 0.12);
            s.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(6 + hit * 6);
            if (hit > 0.35 && s.bounces < 3) this.onRing(hit, s.p);
            s.bounces++;
            if (hit < 0.35 || s.bounces > 6) { s.v.set(0, 0, 0); s.rest = true; }
          }
        }
        if (s.bounces > 1 || s.rest) {
          // ложится набок
          this.tmp.copy(this.X).applyQuaternion(s.q);
          this.tmp.y *= s.rest ? 0 : 0.7;
          if (this.tmp.lengthSq() < 1e-4) this.tmp.set(1, 0, 0);
          this.dq.setFromUnitVectors(this.X, this.tmp.normalize());
          s.q.slerp(this.dq, s.rest ? 1 : 0.3);
        }
      }
      if (s.fade <= 0) { s.life = 0; this.shellMesh.setMatrixAt(i, HIDE); } else { this.m.compose(s.p, s.q, this.tmp.copy(this.one).multiplyScalar(s.fade)); this.shellMesh.setMatrixAt(i, this.m); }
      moved = true;
    }
    if (moved) { this.shellMesh.instanceMatrix.needsUpdate = true; busy = true; }
    let smoke = false;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (p.t >= p.ttl) { if (this.puffAttr.getX(i) !== 0) { this.puffAttr.setX(i, 0); this.puffMesh.setMatrixAt(i, HIDE); smoke = true; } continue; }
      p.t += dt;
      const k = Math.min(1, p.t / p.ttl);
      p.v.multiplyScalar(Math.exp(-dt * 2.6));
      p.v.y += dt * 0.12;
      p.p.addScaledVector(p.v, dt);
      this.m.makeTranslation(p.p.x, p.p.y, p.p.z);
      this.puffMesh.setMatrixAt(i, this.m);
      this.puffAttr.setXYZ(i, p.k * Math.min(1, k * 9) * (1 - k) * (1 - k), p.size * (1 + p.grow * Math.sqrt(k)), p.seed);
      smoke = true;
    }
    if (smoke) { this.puffAttr.needsUpdate = this.puffMesh.instanceMatrix.needsUpdate = true; busy = true; }
    return { busy, shells: moved };
  }
}
