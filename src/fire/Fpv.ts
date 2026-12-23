/** Вид от первого лица: взгляд, прицеливание, отдача, попадания и разбор очереди. */
import { Group, HalfFloatType, LinearFilter, MathUtils, Object3D, PerspectiveCamera, Quaternion, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three';
import { RANGE_CFG } from '../config/fire';
import { RECOIL, RECOIL_PATTERN } from '../config/recoil';
import type { Range } from '../scene/range';
import type { Weapon } from '../weapon/Weapon';
import type { Effects } from './Effects';
import { Spring } from './Spring';

export interface BurstResult { shots: number; hits: number; accuracy: number; score: number; group: number | null; distance: number | null; points: { x: number; y: number }[] }
interface Pending { t: number; target: number; p: Vector3; live: boolean }

/** Поза «от бедра» и сдвиг в координатах камеры: вправо, вниз, вперёд. */
const HIP = new Vector3(0.105, -0.150, -0.30);
const DEG = Math.PI / 180;

export class Fpv {
  readonly camera = new PerspectiveCamera(RANGE_CFG.fov, 1, 0.02, 90);
  readonly hold = new Group();
  readonly scopeCam = new PerspectiveCamera(3, 1, 0.3, 90);
  scopeRT: WebGLRenderTarget | null = null;
  aiming = false;
  ads = 0;
  control = 58;
  velocity = 375;
  calm = false;
  yaw = 0;
  pitch = 0;
  onResult: (r: BurstResult) => void = () => undefined;
  onHit: (target: number, distance: number) => void = () => undefined;
  private recYaw = 0;
  private recPitch = 0;
  private goalYaw = 0;
  private goalPitch = 0;
  private since = 9;
  private raise = 0;
  private swayX = new Spring(120, 16);
  private swayY = new Spring(120, 16);
  private turn: { yaw: number; pitch: number } | null = null;
  private pending: Pending[] = [];
  private burst: { target: number; x: number; y: number }[] = [];
  private shots = 0;
  private wait = -1;
  private eye = new Vector3();
  private dir = new Vector3();
  private off = new Vector3();
  private q = new Quaternion();
  private clock = 0;

  constructor(private weapon: Weapon, private range: Range, private fx: Effects) {
    this.camera.rotation.order = 'YZX';
    this.camera.add(this.hold);
    range.scene.add(this.camera, this.scopeCam);
    for (let i = 0; i < 16; i++) this.pending.push({ t: 0, target: 0, p: new Vector3(), live: false });
  }

  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  setScopeSize(size: number) {
    if (this.scopeRT?.width === size) return;
    this.scopeRT?.dispose();
    this.scopeRT = new WebGLRenderTarget(size, size, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples: 4 });
    this.weapon.glass.ocular.uniforms.tScene.value = this.scopeRT.texture;
  }

  enter() {
    this.hold.add(this.weapon.root);
    this.weapon.root.position.set(0, 0, 0);
    this.weapon.root.rotation.set(0, Math.PI / 2, 0);
    this.yaw = this.pitch = this.recYaw = this.recPitch = this.goalYaw = this.goalPitch = 0;
    this.ads = 0;
    this.raise = 0;
    this.aiming = false;
    this.shots = 0;
    this.wait = -1;
    this.burst.length = 0;
    this.turn = null;
    this.lookAt(1, true);
    this.apply(0);
  }

  leave() {
    this.weapon.root.rotation.set(0, 0, 0);
    this.weapon.glass.ocular.uniforms.uOn.value = 0;
    for (const p of this.pending) p.live = false;
  }

  /** Клавиши 1, 2, 3: развернуться к мишени. */
  lookAt(i: number, instant = false) {
    const t = this.range.targets[i];
    if (!t) return;
    const yaw = -Math.atan2(t.z, t.d);
    const pitch = Math.atan2(t.y - RANGE_CFG.eye, t.d);
    if (instant) { this.yaw = yaw; this.pitch = pitch; } else this.turn = { yaw, pitch };
  }

  look(dx: number, dy: number) {
    // в прицеле мышь медленнее во столько раз, во сколько крупнее картинка
    const zoom = this.ads > 0.6 && this.weapon.slots.sight === 'att_sight_8x' ? 0.16 : 1 - 0.35 * this.ads;
    const k = RANGE_CFG.sens * zoom;
    this.turn = null;
    this.yaw -= dx * k;
    let d = -dy * k;
    if (d < 0 && this.goalPitch > 0) { // игрок сам гасит подъём: вычитаем из отдачи, чтобы после очереди взгляд не нырял
      const use = Math.min(this.goalPitch, -d);
      this.goalPitch -= use;
      this.recPitch -= use;
      d += use;
    }
    this.pitch = MathUtils.clamp(this.pitch + d, -1.2, 1.2);
    this.yaw = MathUtils.clamp(this.yaw, -1.35, 1.35);
    this.swayX.kick(MathUtils.clamp(dx * 0.004, -0.4, 0.4));
    this.swayY.kick(MathUtils.clamp(dy * 0.004, -0.4, 0.4));
  }

  /** Направление пули: точно центр взгляда плюс разброс. */
  fire(index: number) {
    const ads = this.ads;
    const s = (RECOIL.spreadHip + (RECOIL.spreadAds - RECOIL.spreadHip) * ads + RECOIL.spreadGrow * Math.min(index, 20)) * DEG;
    const r = s * Math.sqrt(-2 * Math.log(1 - Math.random() * 0.98)) * 0.5;
    const a = Math.random() * Math.PI * 2;
    this.camera.updateMatrixWorld();
    this.eye.setFromMatrixPosition(this.camera.matrixWorld);
    this.dir.set(Math.cos(a) * r, Math.sin(a) * r, -1).normalize().transformDirection(this.camera.matrixWorld);
    const slot = this.pending.find((p) => !p.live) ?? this.pending[0];
    const h = this.range.trace(this.eye, this.dir, this.velocity, slot.p);
    slot.t = h.time;
    slot.target = h.target;
    slot.live = true;
    this.shots++;
    this.wait = -1;
    // рисунок отдачи: шаг между соседними точками, сжатый статом контроля
    const n = RECOIL_PATTERN.length;
    const p0 = RECOIL_PATTERN[Math.min(index, n - 1)];
    const p1 = RECOIL_PATTERN[Math.min(index + 1, n - 1)];
    const k = Math.max(0.35, 1 - (this.control - 58) * RECOIL.controlGain) * (1 + (RECOIL.adsScale - 1) * ads) * DEG;
    this.goalYaw -= (p1[0] - p0[0]) * k;
    this.goalPitch += (p1[1] - p0[1]) * k;
    this.since = 0;
  }

  burstEnd() { if (this.shots > 0) this.wait = RANGE_CFG.resultDelay; }

  private land(p: Pending) {
    p.live = false;
    if (p.target === -2) return;
    this.fx.hole(p.p, p.target >= 0 ? 0.017 : 0.045);
    this.burst.push({ target: p.target, x: 0, y: 0 });
    if (p.target >= 0) {
      const t = this.range.targets[p.target];
      const b = this.burst[this.burst.length - 1];
      b.x = p.p.z - t.z;
      b.y = p.p.y - t.y;
      this.range.hitTarget(p.target, 1 / (1 + t.d * 0.03));
      this.onHit(p.target, t.d);
    }
  }

  private report() {
    const shots = this.shots;
    const on = this.burst.filter((b) => b.target >= 0);
    // кучность считаем по мишени, в которую пришлось больше всего пуль
    const count = this.range.targets.map((_, i) => on.filter((b) => b.target === i).length);
    const best = count.indexOf(Math.max(...count));
    const pts = on.filter((b) => b.target === best);
    let group = 0;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) group = Math.max(group, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    const score = on.reduce((s, b) => s + (RANGE_CFG.rings.find(([r]) => Math.hypot(b.x, b.y) <= r)?.[1] ?? 0), 0);
    this.onResult({ shots, hits: on.length, accuracy: on.length / shots, score, group: pts.length > 1 ? group * 100 : null, distance: on.length ? this.range.targets[best].d : null, points: pts.map(({ x, y }) => ({ x, y })) });
    this.shots = 0;
    this.burst.length = 0;
  }

  update(dt: number, kickBack: number, kickUp: number, kickRoll: number, tilt: number): boolean {
    this.clock += dt;
    this.since += dt;
    for (const p of this.pending) if (p.live && (p.t -= dt) <= 0) this.land(p);
    if (this.wait >= 0 && (this.wait -= dt) < 0) { this.wait = -1; this.report(); }
    this.ads = MathUtils.clamp(this.ads + (this.aiming && tilt < 0.05 ? dt : -dt) / RANGE_CFG.adsTime, 0, 1);
    this.raise = Math.min(1, this.raise + dt / 0.45);
    if (this.turn) {
      const k = 1 - Math.exp(-dt * 9);
      this.yaw += (this.turn.yaw - this.yaw) * k;
      this.pitch += (this.turn.pitch - this.pitch) * k;
      if (Math.abs(this.turn.yaw - this.yaw) + Math.abs(this.turn.pitch - this.pitch) < 2e-4) this.turn = null;
    }
    if (this.since > RECOIL.recoverDelay) {
      const k = Math.exp(-dt / RECOIL.recover * 1.6);
      this.goalYaw *= k;
      this.goalPitch *= k;
    }
    const c = 1 - Math.exp(-dt / RECOIL.climb);
    this.recYaw += (this.goalYaw - this.recYaw) * c;
    this.recPitch += (this.goalPitch - this.recPitch) * c;
    this.swayX.update(dt);
    this.swayY.update(dt);
    this.camera.rotation.set(0, this.yaw + this.recYaw - Math.PI / 2, 0);
    this.camera.rotateX(this.pitch + this.recPitch);
    this.camera.position.set(0, RANGE_CFG.eye, 0);

    const e = this.ads * this.ads * (3 - 2 * this.ads);
    const ez = 1 - Math.pow(1 - this.raise, 3);
    this.weapon.adsPoint(this.off);
    // точка глаза в осях оружия (x вперёд, y вверх, z вправо) → сдвиг оружия в осях камеры
    const ax = -this.off.z, ay = -this.off.y, az = this.off.x;
    const calm = this.calm ? 0.2 : 1;
    const breath = (1 - e) * calm;
    this.hold.position.set(
      MathUtils.lerp(HIP.x, ax, e) + this.swayX.x * 0.05 * (1 - e * 0.9) + Math.sin(this.clock * 0.9) * 0.0016 * breath,
      MathUtils.lerp(HIP.y, ay, e) - this.swayY.x * 0.05 * (1 - e * 0.9) + Math.sin(this.clock * 1.7) * 0.0020 * breath - (1 - ez) * 0.34 - tilt * 0.035,
      MathUtils.lerp(HIP.z, az, e) + kickBack * (1 - e * 0.55),
    );
    this.hold.rotation.set(
      kickUp * (1 - e * 0.94) * 0.9 - (1 - ez) * 0.7 + tilt * 0.22,
      (1 - e) * 0.018 - this.swayX.x * 0.09 * (1 - e) + tilt * 0.20,
      kickRoll * (1 - e * 0.8) - tilt * 0.42,
    );
    const eight = this.weapon.slots.sight === 'att_sight_8x';
    this.camera.fov = MathUtils.lerp(RANGE_CFG.fov, RANGE_CFG.fovAds, e);
    this.camera.updateProjectionMatrix();
    this.apply(eight ? MathUtils.smoothstep(e, 0.55, 0.95) : 0);
    return true;
  }

  private apply(scopeOn: number) {
    this.camera.updateMatrixWorld(true);
    const g = this.weapon.glass;
    g.ocular.uniforms.uOn.value = scopeOn;
    const lens = this.weapon.mounted.get('att_sight_8x')!.node;
    (g.ocular.uniforms.uInv.value as import('three').Matrix4).copy(lens.matrixWorld).invert();
  }

  get scoped() { return this.weapon.glass.ocular.uniforms.uOn.value > 0; }

  /** Настоящие 8x: угол камеры прицела ровно в восемь раз меньше угла, под которым глаз видит линзу. */
  renderScope(r: WebGLRenderer) {
    if (!this.scopeRT || !this.scoped) return;
    const g = this.weapon.glass.ocular.uniforms;
    const lens = this.weapon.mounted.get('att_sight_8x')!.node;
    this.eye.setFromMatrixPosition(this.camera.matrixWorld).applyMatrix4(g.uInv.value);
    const dist = Math.max(0.03, (g.uC.value as Vector3).x - this.eye.x);
    const tan = (g.uR.value as number) / dist / RANGE_CFG.zoom8;
    this.scopeCam.fov = Math.atan(tan) * 2 / DEG;
    this.scopeCam.updateProjectionMatrix();
    const p = this.weapon.points.get('att_sight_8x__scope_cam') as Object3D;
    this.scopeCam.position.copy(p.position).applyMatrix4(lens.matrixWorld);
    this.camera.getWorldQuaternion(this.q);
    this.scopeCam.quaternion.copy(this.q);
    this.scopeCam.updateMatrixWorld();
    const vis = this.weapon.root.visible;
    this.weapon.root.visible = false;
    r.setRenderTarget(this.scopeRT);
    r.clear();
    r.render(this.range.scene, this.scopeCam);
    r.setRenderTarget(null);
    this.weapon.root.visible = vis;
  }
}
