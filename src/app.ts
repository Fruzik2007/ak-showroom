/** Связывает всё вместе: режимы, винтовку, стрельбу, звук, камеру и кадр. Интерфейс общается только с этим классом. */
import { ACESFilmicToneMapping, Color, PCFShadowMap, Quaternion, Raycaster, Vector2, Vector3, WebGLRenderer } from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { AudioEngine } from './audio/engine';
import type { ShotKind } from './audio/synth';
import { ATTACHMENTS, SLOTS, type Slot, type StockId } from './config/attachments';
import { BASE_SPAN, EXPLODED, FIRE, FIRE_NARROW, VIEWS, XRAY, type CameraPreset, type ViewId } from './config/cameras';
import { FIRE_CFG, KICK } from './config/fire';
import { SKINS, type SkinDef } from './config/skins';
import { computeStats, type Stats } from './config/stats';
import { CameraRig } from './core/camera';
import { loadAssets } from './core/loader';
import { Loop } from './core/loop';
import { detailTexture } from './core/noise';
import { Pipeline } from './core/pipeline';
import { QualityManager, type QualityLevel } from './core/quality';
import { approach, ModeMachine, type Mode } from './core/state';
import { readUrl, writeUrl, type ShareState } from './core/url';
import { Effects } from './fire/Effects';
import { FireControl } from './fire/FireControl';
import { Fpv, type BurstResult } from './fire/Fpv';
import { Spring } from './fire/Spring';
import { StudioTarget } from './fire/StudioTarget';
import { makeEnvironment } from './scene/environment';
import { Range } from './scene/range';
import { FLOOR_Y, Studio } from './scene/studio';
import { customDef, DEFAULT_CUSTOM, type CustomState } from './skins/custom';
import { SkinManager } from './skins/SkinManager';
import { Gadgets } from './weapon/Gadgets';
import { Weapon } from './weapon/Weapon';

export interface AppEvents {
  mode(m: Mode, prev: Mode): void; skin(d: SkinDef): void; stats(s: Stats): void; ammo(n: number, reloading: boolean): void; label(name: string | null, x: number, y: number): void;
  result(r: BurstResult): void; hit(): void; aim(on: boolean): void; quality(l: QualityLevel, auto: boolean): void; warn(next: Mode): void;
}

const WARN_KEY = 'kustar.warned';
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export class App {
  readonly machine = new ModeMachine();
  readonly rig = new CameraRig();
  readonly audio = new AudioEngine();
  readonly quality = new QualityManager();
  readonly state: ShareState = readUrl();
  custom: CustomState = this.state.custom ?? DEFAULT_CUSTOM;
  on: Partial<AppEvents> = {};
  readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly touch = matchMedia('(pointer: coarse)').matches;
  calm = this.reduced;
  explodeSlider = 1;
  view: ViewId | null = 'overview';

  r!: WebGLRenderer;
  studio!: Studio;
  range: Range | null = null;
  fpv: Fpv | null = null;
  weapon!: Weapon;
  skins!: SkinManager;
  pipe!: Pipeline;
  fx!: Effects;
  gadgets!: Gadgets;
  target!: StudioTarget;
  fire!: FireControl;
  loop!: Loop;

  private world: 'studio' | 'range' = 'studio';
  private fade = 0;
  private ignition = -1;
  private back = new Spring(KICK.back.k, KICK.back.d);
  private up = new Spring(KICK.up.k, KICK.up.d);
  private roll = new Spring(KICK.roll.k, KICK.roll.d);
  private camKick = new Spring(KICK.camera.k, KICK.camera.d);
  private heat = 0;
  private wearShown = 0;
  private size = { w: 1, h: 1 };
  private a = new Vector3();
  private b = new Vector3();
  private hitAt = new Vector3();
  private q4 = new Quaternion();
  private ray = new Raycaster();
  private accent = new Color('#d98b4a');
  private accentGoal = new Color('#d98b4a');
  private wasAiming = false;
  private lastAmmo = '';

  constructor(readonly canvas: HTMLCanvasElement) {}

  async boot(progress: (k: number, stage: 'model' | 'shaders') => void) {
    const r = this.r = new WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 1.04;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.info.autoReset = false;
    RectAreaLightUniformsLib.init();
    const [assets] = await Promise.all([loadAssets((k) => progress(k, 'model')), document.fonts.ready.catch(() => undefined)]);
    progress(1, 'shaders');
    await nextFrame();
    const q = this.quality;
    this.studio = new Studio();
    this.studio.scene.environment = makeEnvironment(r, 'studio');
    const w = this.weapon = new Weapon(assets);
    this.studio.scene.add(w.root);
    await nextFrame();
    this.skins = new SkinManager(r, w, assets, detailTexture(), q.preset.textures);
    this.fx = new Effects(w.shellGeometry);
    this.fx.calm = this.calm;
    w.body.add(this.fx.muzzle);
    this.fx.attachTo(this.studio.scene, FLOOR_Y, 9);
    this.fx.onRing = (s) => this.audio.ring(s);
    this.gadgets = new Gadgets(w);
    this.target = new StudioTarget();
    this.studio.scene.add(this.target.group, this.gadgets.dot.group);
    this.gadgets.solids = [this.target.plate, this.studio.floor];
    this.fire = new FireControl({
      shot: (i, age) => this.shot(i, age),
      dry: () => this.audio.foley('dry'),
      phase: (p) => { if (p !== 'ready') this.audio.foley(p); },
      burstEnd: () => this.fpv?.burstEnd(),
    });
    w.onClick = (k) => this.audio.foley(k === 'attach' ? 'attach' : k === 'detach' ? 'detach' : 'stock');

    for (const s of SLOTS) w.setAttachment(s, this.state.slots[s], true);
    w.setStock(this.state.stock, true);
    this.wearShown = this.state.wear;
    const def = this.skinDef(this.state.skin);
    await this.skins.select(def, null, true);
    this.setAccent(def, true);
    this.skins.onWave = (d) => this.setAccent(d);

    this.pipe = new Pipeline(r, q.preset);
    q.onChange = () => { this.pipe.setQuality(q.preset); this.resize(); this.on.quality?.(q.level, q.auto); };
    this.resize();
    addEventListener('resize', () => this.resize());
    this.machine.guard = (n) => this.guard(n);
    this.machine.on((n, p) => this.enter(n, p));

    // прогреваем все программы заранее, иначе первый выстрел и X-Ray дадут рывок
    this.rig.go(this.framed(VIEWS.overview), true);
    this.rig.update(0, false);
    w.xrayT = 0.5;
    w.update(0);
    this.fx.prime(true);
    this.studio.setIgnition(10);
    this.target.group.visible = true;
    for (const m of w.mounted.values()) m.node.visible = true;
    r.setRenderTarget(this.pipe.target); // ключ программы зависит от цели рендера
    const compiled = r.compileAsync(this.studio.scene, this.rig.camera);
    r.setRenderTarget(null);
    await compiled;
    this.studio.renderReflection(r, this.rig.camera);
    this.pipe.render(this.studio.scene, this.rig.camera);
    this.fx.prime(false);
    w.xrayT = 0;
    w.invalidate();
    w.update(0);
    this.target.update(0, false);
    this.studio.setIgnition(-1);
    this.studio.spot.shadow.needsUpdate = true;
    progress(1, 'shaders');

    this.loop = new Loop((dt) => this.update(dt), (dt) => this.render(dt), (ms) => q.sample(ms));
    this.on.stats?.(this.stats);
    this.on.skin?.(def);
  }

  /** Свет включается по очереди, камера выезжает на героя. */
  start(instant = false) {
    this.ignition = instant || this.reduced ? 10 : 0;
    this.fade = instant ? 1 : 0;
    if (!instant && !this.reduced) {
      this.rig.place(1.35, 0.42, 3.6);
      this.rig.speed = 1.5;
      setTimeout(() => { this.rig.speed = 5; }, 2600);
    }
    this.quality.rest(150);
    this.loop.start();
    if (!new URLSearchParams(location.search).has("nowarm")) setTimeout(() => void this.skins.warm(), instant ? 300 : 3500);
  }

  // --- состояние витрины

  get stats() { return computeStats(this.weapon.slots, this.weapon.stock); }
  skinDef(id: string): SkinDef { return id === 'custom' ? customDef(this.custom) : SKINS.find((s) => s.id === id) ?? SKINS[0]; }
  private save() { Object.assign(this.state, { slots: { ...this.weapon.slots }, stock: this.weapon.stock, custom: this.custom }); writeUrl(this.state); }

  async selectSkin(id: string) {
    this.state.skin = id;
    const d = this.skinDef(id);
    this.on.skin?.(d);
    this.audio.foley('wave');
    this.quality.rest(20);
    this.save();
    await this.skins.select(d, nextFrame, this.reduced);
    this.loop.invalidate();
  }

  async setCustom(c: CustomState, wave = false) {
    this.custom = c;
    this.state.skin = 'custom';
    const d = customDef(c);
    this.on.skin?.(d);
    this.save();
    await this.skins.select(d, nextFrame, !wave || this.reduced);
    this.setAccent(d);
    this.loop.invalidate();
  }

  setWear(v: number) { this.state.wear = v; this.save(); }

  setAttachment(slot: Slot, id: string | null) {
    this.weapon.setAttachment(slot, id);
    this.studio.spot.shadow.needsUpdate = true;
    if (slot === 'muzzle') { void this.audio.prepare(this.kind); this.reframe(); }
    this.on.stats?.(this.stats);
    this.save();
  }

  setStock(id: StockId) { this.weapon.setStock(id); this.reframe(); this.on.stats?.(this.stats); this.save(); }

  setMuted(m: boolean) { this.audio.setMuted(m); }
  setCalm(on: boolean) { this.calm = on; this.fx.calm = on; if (this.fpv) this.fpv.calm = on; }

  private setAccent(d: SkinDef, instant = false) {
    this.accentGoal.set(d.accent);
    if (instant) this.accent.copy(this.accentGoal);
  }

  // --- режимы

  get warned() { return sessionStorage.getItem(WARN_KEY) === '1'; }
  confirmWarning() { sessionStorage.setItem(WARN_KEY, '1'); }

  private guard(n: Mode) {
    if (n === 'fpv' && this.touch) return false;
    if ((n === 'fire' || n === 'fpv') && !this.warned) { this.on.warn?.(n); return false; }
    return true;
  }

  private enter(n: Mode, p: Mode) {
    this.fire.reset();
    this.fire.armed = this.machine.targets.armed;
    this.quality.rest(60);
    this.on.label?.(null, 0, 0);
    if (n === 'fire' || n === 'fpv') { this.audio.foley('selector'); void this.audio.prepare(this.kind); }
    else if (n !== 'studio' || p === 'exploded') this.audio.foley('servo');
    this.fx.dismiss = n !== 'fire' && n !== 'fpv';
    if (n !== 'fpv') this.rig.go(n === 'exploded' ? EXPLODED : n === 'xray' ? this.framed(XRAY) : n === 'fire' ? (this.size.w < this.size.h ? FIRE_NARROW : FIRE) : this.framed(VIEWS.overview));
    this.view = n === 'studio' ? 'overview' : null;
    this.on.mode?.(n, p);
    this.loop.invalidate();
  }

  /** Кадр подстраивается под длину сборки: с насадкой и длинным прикладом камера отходит и сдвигает центр. */
  private framed(p: CameraPreset): CameraPreset {
    const { back, front } = this.weapon.span();
    const grow = Math.max(0, front - back - BASE_SPAN);
    const shift = (front + back) / 2;
    return { ...p, w: p.w + grow * 1.12, target: [p.target[0] + shift, p.target[1], p.target[2]] };
  }

  private reframe() {
    const m = this.machine.mode;
    if (m === 'studio' && this.view === 'overview') this.rig.reframe(this.framed(VIEWS.overview));
    else if (m === 'xray') this.rig.reframe(this.framed(XRAY));
  }

  setView(v: ViewId) {
    if (this.machine.mode === 'fire' || this.machine.mode === 'fpv') return;
    if (this.machine.mode !== 'studio' && v === 'overview') { this.rig.go(this.machine.mode === 'exploded' ? EXPLODED : this.framed(XRAY)); return; }
    this.view = v;
    this.rig.go(v === 'overview' ? this.framed(VIEWS.overview) : VIEWS[v]);
    this.loop.invalidate();
  }

  /** Мир меняется в полной темноте, поэтому обе сцены никогда не видны одновременно. */
  private swapWorld(to: 'studio' | 'range') {
    this.world = to;
    this.fx.clear();
    if (to === 'range') {
      this.ensureRange();
      this.fpv!.enter();
      this.fx.attachTo(this.range!.scene, 0, 60);
      this.range!.scene.add(this.gadgets.dot.group);
      this.gadgets.solids = this.range!.solids;
      this.gadgets.flashlightPower = 420;
      this.gadgets.far = 60;
      this.pipe.look.aoRadius = 0.12;
      this.pipe.look.threshold = 1.9;
    } else {
      this.fpv?.leave();
      this.studio.scene.add(this.weapon.root, this.gadgets.dot.group);
      this.fx.attachTo(this.studio.scene, FLOOR_Y, 9);
      this.gadgets.solids = [this.target.plate, this.studio.floor];
      this.gadgets.flashlightPower = 16;
      this.gadgets.far = 6;
      this.pipe.look.aoRadius = 0.045;
      this.pipe.look.threshold = 1.6;
      this.studio.spot.shadow.needsUpdate = true;
      this.rig.snap();
    }
    this.audio.setWorld(to);
    this.quality.rest(90);
  }

  private ensureRange() {
    if (this.range) return;
    this.range = new Range(makeEnvironment(this.r, 'range', 256));
    this.fpv = new Fpv(this.weapon, this.range, this.fx);
    this.fpv.calm = this.calm;
    this.fpv.onResult = (r) => this.on.result?.(r);
    this.fpv.onHit = (_, d) => { this.audio.foley('paper', d / 343, 1 / (1 + d * 0.05)); this.on.hit?.(); };
    this.fpv.resize(this.size.w / this.size.h);
    this.fpv.setScopeSize(this.quality.level === 'low' ? 512 : 1024);
  }

  // --- стрельба

  private get kind(): ShotKind { const m = this.weapon.slots.muzzle; return m === 'att_muzzle_supp' ? 'supp' : m === 'att_muzzle_home' ? 'home' : m === 'att_muzzle_brake' ? 'brake' : 'plain'; }

  private shot(index: number, _age: number) {
    const w = this.weapon;
    const kind = this.kind;
    const quiet = kind === 'supp' || kind === 'home';
    const st = this.stats;
    this.audio.shot(kind, index);
    this.fx.flash(quiet, kind === 'brake');
    const soft = this.calm ? 0.35 : 1;
    const ramp = 1 + KICK.ramp * Math.min(1, index / KICK.rampShots);
    const k = (1 - (st.control - 58) * 0.008) * soft * ramp;
    this.back.kick(KICK.back.v * k);
    this.up.kick(KICK.up.v * k * (0.85 + Math.random() * 0.3));
    this.roll.kick(KICK.roll.v * k * (Math.random() < 0.5 ? -1 : 1));
    if (!this.calm) this.camKick.kick(KICK.camera.v * ramp * (kind === 'brake' ? 1.2 : quiet ? 0.6 : 1));
    this.heat = Math.min(1, this.heat + FIRE_CFG.heatPerShot);
    w.body.updateWorldMatrix(true, true);
    w.body.getWorldQuaternion(this.q4);
    this.b.set(1, 0, 0).applyQuaternion(this.q4);
    w.muzzlePoint(this.a);
    this.fx.muzzle.position.copy(this.a);
    w.body.worldToLocal(this.fx.muzzle.position);
    const n = index > 5 ? 2 : 1;
    for (let i = 0; i < n; i++) this.fx.puff(this.a, this.b, this.world === 'range' ? 0.05 : 0.07, (quiet ? 0.10 : 0.15) + Math.min(0.1, index * 0.006));
    if (this.world === 'studio') {
      const hit = this.hitAt;
      if (this.target.impact(this.a, this.b, hit)) {
        // небольшой разброс, чтобы попадания не слипались в одну точку
        hit.y += (Math.random() - 0.4) * 0.035;
        hit.z += (Math.random() - 0.5) * 0.035;
        this.fx.hole(hit, 0.022);
        this.fx.puff(hit, this.b.negate(), 0.04, 0.22);
        this.target.hit();
        if (index % 2 === 0) this.audio.foley('hit', 0.02, 0.5);
      }
    } else if (this.fpv) {
      this.fpv.control = st.control;
      this.fpv.velocity = st.velocity;
      this.fpv.fire(index);
    }
    this.a.copy(w.sockets.get('fx_eject')!);
    w.body.localToWorld(this.a);
    this.fx.eject(this.a, this.q4);
  }

  // --- кадр

  private update(raw: number): boolean {
    const dt = Math.min(raw, FIRE_CFG.maxStep);
    const { weapon: w, machine, fx } = this;
    const t = machine.targets;
    let busy = false;
    const mark = (v: boolean) => { if (v) busy = true; };

    // свет и затемнение
    if (this.ignition >= 0 && this.ignition < 10) { this.ignition += dt; this.studio.setIgnition(this.ignition); if (this.ignition > 2.4) this.ignition = 10; busy = true; } else if (this.ignition === 10) this.studio.setIgnition(10);
    const goalFade = this.world === t.world ? 1 : 0;
    if (this.fade !== goalFade) { this.fade = approach(this.fade, goalFade, dt / 0.26); busy = true; }
    if (this.world !== t.world && this.fade === 0) { this.swapWorld(t.world); busy = true; }
    this.pipe.look.fade = this.fade * this.fade * (3 - 2 * this.fade);

    // взрыв-схема и X-Ray: линейно к цели, сглаживание внутри деталей
    const ex = t.explode * this.explodeSlider;
    if (w.explode !== ex) { w.explode = approach(w.explode, ex, dt / (this.reduced ? 0.25 : 1.35)); w.invalidate(); busy = true; }
    if (w.xrayT !== t.xray) { w.xrayT = approach(w.xrayT, t.xray, dt / (this.reduced ? 0.2 : 0.9)); w.invalidate(); busy = true; }
    this.studio.dim = 1 - 0.72 * w.xrayT;
    this.pipe.look.ao = 0.9 * (1 - w.xrayT);
    this.pipe.look.bloom = 0.16 + 0.10 * w.xrayT;

    // механика
    mark(this.fire.update(raw));
    const ammo = `${this.fire.ammo}${this.fire.reloading}`;
    if (ammo !== this.lastAmmo) { this.lastAmmo = ammo; this.on.ammo?.(this.fire.ammo, this.fire.reloading); }
    const f = this.fire;
    const armed = t.armed ? 1 : 0;
    if (w.selector !== armed) { w.selector = approach(w.selector, armed, dt * 7); w.invalidate(); busy = true; }
    if (f.active || w.bolt || w.trigger || w.mag) { w.bolt = f.bolt; w.trigger = f.trigger; w.mag = f.mag; w.ammo = f.ammo; w.invalidate(); busy = true; } else if (w.ammo !== f.ammo) { w.ammo = f.ammo; w.invalidate(); }
    const kb = this.back.update(dt), ku = this.up.update(dt), kr = this.roll.update(dt), kc = this.camKick.update(dt);
    if (this.back.active || this.up.active || this.roll.active || this.camKick.active) busy = true;
    if (this.heat > 0) { this.heat = Math.max(0, this.heat - dt * FIRE_CFG.heatCool); busy = true; }
    w.u.uHeat.value = this.heat;
    if (Math.abs(this.wearShown - this.state.wear) > 1e-4) { this.wearShown += (this.state.wear - this.wearShown) * (1 - Math.exp(-dt * 22)); if (Math.abs(this.wearShown - this.state.wear) < 1e-3) this.wearShown = this.state.wear; busy = true; }
    w.u.uWear.value = this.wearShown;
    if (!this.accent.equals(this.accentGoal)) { this.accent.lerp(this.accentGoal, 1 - Math.exp(-dt * 6)); if (Math.abs(this.accent.r - this.accentGoal.r) + Math.abs(this.accent.g - this.accentGoal.g) + Math.abs(this.accent.b - this.accentGoal.b) < 0.004) this.accent.copy(this.accentGoal); busy = true; }
    w.setAccent(this.accent);
    this.studio.setTint(this.accent);

    const moved = w.update(dt);
    mark(moved);
    if (this.world === 'studio') {
      const e = w.explode;
      w.root.position.y = 0.135 * e * e * (3 - 2 * e);
      w.body.position.set(-kb, f.tilt * 0.03, 0);
      w.body.rotation.set(kr * 0.5 + f.tilt * 0.22, 0, ku * 0.8 + f.tilt * 0.06);
      const wantPlate = machine.mode === 'fire' || (this.gadgets.active && machine.mode === 'studio');
      const plate = this.target.update(dt, wantPlate);
      mark(plate);
      this.rig.kick.set(-kc * 0.6, kc * 0.35, 0);
      mark(this.rig.update(dt, t.idle && !this.reduced && w.explode < 0.01));
      if (moved || plate || busy) this.studio.spot.shadow.needsUpdate = true;
    } else {
      w.root.position.y = 0;
      w.body.position.set(0, 0, 0);
      w.body.rotation.set(0, 0, 0);
      const p = this.fpv!;
      mark(p.update(dt, kb, ku * 0.9, kr * 0.6, f.tilt));
      this.range!.update(dt);
      const aiming = p.ads > 0.5;
      if (aiming !== this.wasAiming) { this.wasAiming = aiming; this.on.aim?.(aiming); }
    }
    mark(fx.update(dt).busy);
    mark(this.gadgets.update(dt, w.explode < 0.02 && w.xrayT < 0.02));
    mark(this.skins.update(dt));
    return busy;
  }

  private render(_dt: number) {
    const { r } = this;
    r.info.reset();
    if (this.world === 'studio') {
      this.studio.renderReflection(r, this.rig.camera);
      this.pipe.render(this.studio.scene, this.rig.camera);
    } else {
      this.fpv!.renderScope(r);
      this.pipe.render(this.range!.scene, this.fpv!.camera);
    }
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    const p = this.quality.preset;
    let d = Math.min(devicePixelRatio, p.dpr);
    d = Math.min(d, Math.sqrt(p.maxPixels / (w * h)));
    this.size = { w, h };
    this.applySize(w, h, d);
    this.fpv?.setScopeSize(this.quality.level === 'low' ? 512 : 1024);
    this.loop?.invalidate(3);
  }

  private applySize(w: number, h: number, d: number) {
    this.r.setPixelRatio(d);
    this.r.setSize(w, h, false);
    const W = Math.floor(w * d), H = Math.floor(h * d);
    this.pipe.resize(W, H);
    this.studio.resize(W, H, this.quality.preset);
    this.rig.resize(w, h);
    this.fpv?.resize(w / h);
  }

  /** Снимок без интерфейса: рисуем крупнее экрана и сразу возвращаем размер обратно. */
  async photo(): Promise<Blob | null> {
    const { w, h } = this.size;
    const k = Math.min(2, Math.sqrt(8.3e6 / (w * h)));
    this.rig.setInsets({ top: 0, bottom: 0, left: 0, right: 0 });
    for (let i = 0; i < 90; i++) this.rig.update(1 / 30, false);
    this.applySize(w, h, Math.max(1, k));
    this.studio.spot.shadow.needsUpdate = true;
    this.render(0);
    const blob = new Promise<Blob | null>((ok) => this.canvas.toBlob(ok, 'image/png'));
    this.resize();
    this.on.mode?.(this.machine.mode, this.machine.mode); // интерфейс заново сообщит свои отступы
    this.render(0);
    return blob;
  }

  // --- указатель

  pickAt(x: number, y: number): string | null {
    if (this.world !== 'studio') return null;
    this.ray.setFromCamera(new Vector2((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2), this.rig.camera);
    this.ray.far = 20;
    return this.weapon.pick(this.ray)?.name ?? null;
  }

  focusPart(name: string) {
    const b = this.weapon.bounds(name);
    this.rig.focus(b.getCenter(new Vector3()), b.getSize(new Vector3()).length());
    this.audio.foley('ui');
    this.loop.invalidate();
  }

  attachmentName(id: string) { return ATTACHMENTS.find((a) => a.id === id)?.name ?? id; }
}
