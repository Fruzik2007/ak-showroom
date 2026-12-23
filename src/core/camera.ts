/** Орбитальная камера: цель и текущее значение разделены, поэтому любой переезд прерывается жестом без рывка. */
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { CAM, type CameraPreset } from '../config/cameras';

interface Orbit { theta: number; phi: number; radius: number; target: Vector3 }

export class CameraRig {
  readonly camera = new PerspectiveCamera(CAM.fov, 1, CAM.near, CAM.far);
  private cur: Orbit = { theta: 1.5, phi: 0.35, radius: 3.4, target: new Vector3(0, -0.05, 0) };
  private goal: Orbit = { theta: 0.4, phi: 0.16, radius: 1.8, target: new Vector3(0, -0.05, 0) };
  private vel = { theta: 0, phi: 0 };
  private preset: CameraPreset | null = null;
  private idle = 0;
  private aspect = 1;
  /** Отступы интерфейса в пикселях: герой держится в центре свободной области. */
  private inset = { top: 0, bottom: 0, left: 0, right: 0 };
  private insetCur = { x: 0, y: 0 };
  private size = { w: 1, h: 1 };
  /** Скорость догоняния; интро делает её меньше. */
  speed = 5;
  autoRotate = true;
  dragging = false;
  kick = new Vector3();
  constructor() { this.camera.name = 'studio'; }

  resize(w: number, h: number) {
    this.size = { w, h };
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    this.refit();
  }

  setInsets(i: Partial<typeof this.inset>) { Object.assign(this.inset, i); this.refit(); }

  private refit() { if (this.preset) this.goal.radius = this.fit(this.preset); }

  /** Расстояние, при котором нужные метры помещаются в свободную часть экрана. */
  private fit(p: CameraPreset) {
    const t = Math.tan(MathUtils.degToRad(CAM.fov / 2));
    const fw = Math.max(0.35, (this.size.w - this.inset.left - this.inset.right) / this.size.w);
    const fh = Math.max(0.35, (this.size.h - this.inset.top - this.inset.bottom) / this.size.h);
    return MathUtils.clamp(Math.max(p.w / (2 * t * this.aspect * fw), p.h / (2 * t * fh)) * 1.06, CAM.minRadius, CAM.maxRadius * 1.6);
  }

  go(p: CameraPreset, instant = false) {
    this.preset = p;
    // ближайший оборот, чтобы камера не наматывала круги
    const d = MathUtils.euclideanModulo(p.theta - this.cur.theta + Math.PI, Math.PI * 2) - Math.PI;
    this.goal.theta = this.cur.theta + d;
    this.goal.phi = p.phi;
    this.goal.target.set(...p.target);
    this.goal.radius = this.fit(p);
    this.vel.theta = this.vel.phi = 0;
    this.idle = 0;
    if (instant) this.snap();
  }

  /** Меняет расстояние и центр кадра, не трогая поворот, который выбрал зритель. */
  reframe(p: CameraPreset) {
    this.preset = p;
    this.goal.target.set(...p.target);
    this.goal.radius = this.fit(p);
    this.idle = 0;
  }

  snap() { Object.assign(this.cur, { theta: this.goal.theta, phi: this.goal.phi, radius: this.goal.radius }); this.cur.target.copy(this.goal.target); }
  place(theta: number, phi: number, radius: number) { this.cur.theta = theta; this.cur.phi = phi; this.cur.radius = radius; }

  focus(c: Vector3, size: number) {
    this.preset = null;
    this.goal.target.copy(c);
    const t = Math.tan(MathUtils.degToRad(CAM.fov / 2));
    this.goal.radius = MathUtils.clamp((size * 0.9) / (t * Math.min(this.aspect, 1.5)), CAM.minRadius * 1.3, CAM.maxRadius);
    this.idle = 0;
  }

  rotate(dx: number, dy: number) {
    const k = 0.0052;
    this.goal.theta -= dx * k;
    this.goal.phi = MathUtils.clamp(this.goal.phi + dy * k, CAM.minPhi, CAM.maxPhi);
    this.vel.theta = MathUtils.lerp(this.vel.theta, -dx * k * 60, 0.35);
    this.vel.phi = MathUtils.lerp(this.vel.phi, dy * k * 60, 0.35);
    this.idle = 0;
  }

  zoom(f: number) {
    this.preset = null;
    this.goal.radius = MathUtils.clamp(this.goal.radius * f, CAM.minRadius, CAM.maxRadius);
    this.idle = 0;
  }

  touch() { this.idle = 0; }
  get angles() { return { theta: this.cur.theta, phi: this.cur.phi, radius: this.cur.radius }; }

  update(dt: number, allowIdle: boolean): boolean {
    const { cur, goal } = this;
    if (!this.dragging) {
      const d = Math.exp(-dt * 3.6);
      goal.theta += this.vel.theta * dt;
      goal.phi = MathUtils.clamp(goal.phi + this.vel.phi * dt, CAM.minPhi, CAM.maxPhi);
      this.vel.theta *= d;
      this.vel.phi *= d;
      if (Math.abs(this.vel.theta) < 1e-3) this.vel.theta = 0;
      if (Math.abs(this.vel.phi) < 1e-3) this.vel.phi = 0;
    } else {
      this.vel.theta *= Math.exp(-dt * 12);
      this.vel.phi *= Math.exp(-dt * 12);
    }
    this.idle = allowIdle && !this.dragging ? this.idle + dt : 0;
    let turning = false;
    if (this.autoRotate && this.idle > CAM.idleDelay) {
      goal.theta += CAM.idleSpeed * dt * MathUtils.smoothstep(this.idle, CAM.idleDelay, CAM.idleDelay + 2.5);
      turning = true;
    }
    const k = 1 - Math.exp(-dt * this.speed);
    const kr = 1 - Math.exp(-dt * (this.dragging ? 18 : this.speed));
    const e = Math.abs(goal.theta - cur.theta) + Math.abs(goal.phi - cur.phi) + Math.abs(goal.radius - cur.radius) + goal.target.distanceTo(cur.target);
    cur.theta += (goal.theta - cur.theta) * kr;
    cur.phi += (goal.phi - cur.phi) * kr;
    cur.radius += (goal.radius - cur.radius) * k;
    cur.target.lerp(goal.target, k);
    const ix = (this.inset.left - this.inset.right) / 2;
    const iy = (this.inset.bottom - this.inset.top) / 2;
    const ie = Math.abs(ix - this.insetCur.x) + Math.abs(iy - this.insetCur.y);
    this.insetCur.x += (ix - this.insetCur.x) * k;
    this.insetCur.y += (iy - this.insetCur.y) * k;
    this.apply();
    return turning || e > 2e-4 || ie > 0.3 || this.vel.theta !== 0 || this.vel.phi !== 0 || this.kick.lengthSq() > 1e-10;
  }

  private apply() {
    const { cur, camera } = this;
    const dir = new Vector3(Math.sin(cur.theta) * Math.cos(cur.phi), Math.sin(cur.phi), Math.cos(cur.theta) * Math.cos(cur.phi));
    let r = cur.radius;
    // камера не заходит внутрь модели: расстояние до габаритов не меньше зазора
    for (let i = 0; i < 24; i++) {
      const px = cur.target.x + dir.x * r, py = cur.target.y + dir.y * r, pz = cur.target.z + dir.z * r;
      const dx = Math.max(-0.46 - px, 0, px - 0.47), dy = Math.max(-0.23 - py, 0, py - 0.09), dz = Math.max(-0.035 - pz, 0, pz - 0.035);
      if (Math.hypot(dx, dy, dz) >= CAM.clearance) break;
      r += 0.02;
    }
    camera.position.copy(cur.target).addScaledVector(dir, r).add(this.kick);
    camera.position.y = Math.max(camera.position.y, -0.225);
    camera.lookAt(cur.target.x, cur.target.y, cur.target.z);
    camera.setViewOffset(this.size.w, this.size.h, -this.insetCur.x, this.insetCur.y, this.size.w, this.size.h);
    camera.updateMatrixWorld();
  }
}
