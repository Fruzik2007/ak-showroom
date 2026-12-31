/** Винтовка: детали, обвесы, взрыв-схема, анимация механики, X-Ray. Все состояния заданы числами, поэтому любой переход можно прервать. */
import { Box3, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix3, Matrix4, Mesh, Object3D, Vector3, type Intersection, type Material, type Raycaster } from 'three';
import { ATTACHMENTS, SLOT_HOST, SLOT_SOCKET, SLOTS, type Slot, type StockId } from '../config/attachments';
import { MAG_SIZE } from '../config/stats';
import type { Assets } from '../core/loader';
import { createGlass, type GlassSet } from './glass';
import { createWeaponMaterial, type WeaponUniforms } from './material';
import { createXrayMaterials, type XrayMaterials } from './xray';

const INNER = new Set(['barrel', 'bolt', 'bolt_carrier', 'recoil_spring', 'spring_guide', 'trigger', 'mag_spring', 'rounds', 'gas_tube']);
const MAG_GROUP = new Set(['magazine', 'mag_tape', 'mag_spring', 'rounds']);

export interface Part { name: string; node: Object3D; mesh: Mesh; ghost: Mesh | null; rest: Vector3; dir: Vector3; dist: number; order: number; inner: boolean; on: number }
interface Mounted { id: string; slot: Slot; node: Object3D; t: number; target: number; from: Vector3; clicked: boolean }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const outBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export class Weapon {
  /** root ставит сцена, body двигают отдача и парение. */
  readonly root = new Group();
  readonly body = new Group();
  readonly parts = new Map<string, Part>();
  readonly sockets = new Map<string, Vector3>();
  readonly material;
  readonly u: WeaponUniforms;
  readonly attMaterial;
  readonly attU: WeaponUniforms;
  readonly glass: GlassSet;
  readonly mounted = new Map<string, Mounted>();
  readonly points = new Map<string, Object3D>();
  readonly xray: XrayMaterials;
  readonly shellGeometry: BufferGeometry;
  rounds!: InstancedMesh;
  stock: StockId = 'stock_wood';
  slots: Record<Slot, string | null> = { sight: null, muzzle: null, underbarrel: null, laser: null };
  onClick: (kind: 'attach' | 'detach' | 'stock') => void = () => undefined;

  /** Управляющие величины 0..1. */
  explode = 0;
  xrayT = 0;
  bolt = 0;
  trigger = 0;
  mag = 0;
  selector = 0;
  ammo = MAG_SIZE;
  private roundRest: Matrix4[] = [];
  private stockT: Record<StockId, number> = { stock_wood: 1, stock_shovel: 0, stock_tactical: 0 };
  private maxOrder = 1;
  private rest: { geometry: BufferGeometry; rest: Matrix4 }[] = [];
  private attRest: { geometry: BufferGeometry; rest: Matrix4 }[] = [];
  private dirty = true;

  constructor(assets: Assets) {
    const a = createWeaponMaterial();
    this.material = a.material;
    this.u = a.u;
    const b = createWeaponMaterial();
    this.attMaterial = b.material;
    this.attU = b.u;
    this.xray = createXrayMaterials();
    this.glass = createGlass();
    this.root.add(this.body);
    assets.rifle.updateMatrixWorld(true);
    assets.attachments.updateMatrixWorld(true);

    const nodes: Object3D[] = [];
    assets.rifle.traverse((o) => { if (o !== assets.rifle) nodes.push(o); });
    const roundNodes = nodes.filter((o) => o.name.startsWith('round_')).sort((p, q) => p.name.localeCompare(q.name));
    for (const o of nodes) {
      if (o.name.startsWith('socket_') || o.name.startsWith('fx_') || o.name.startsWith('cam_')) {
        this.sockets.set(o.name, o.getWorldPosition(new Vector3()));
        continue;
      }
      const m = o as Mesh;
      if (!m.isMesh || o.name.startsWith('round_')) continue;
      this.rest.push({ geometry: m.geometry, rest: m.matrixWorld.clone() });
      const mesh = new Mesh(m.geometry, this.material);
      this.addPart(o.name, mesh, m.position.clone(), o.userData);
    }
    // 30 узлов-патронов превращаются в один вызов отрисовки
    const rm = roundNodes[0] as Mesh;
    this.rest.push({ geometry: rm.geometry, rest: rm.matrixWorld.clone() });
    this.rounds = new InstancedMesh(rm.geometry, this.material, roundNodes.length);
    this.rounds.instanceMatrix.setUsage(DynamicDrawUsage);
    roundNodes.forEach((n, i) => { this.roundRest.push(n.matrixWorld.clone()); this.rounds.setMatrixAt(i, n.matrixWorld); });
    this.rounds.computeBoundingSphere();
    this.addPart('rounds', this.rounds, new Vector3(), roundNodes[0].userData);

    let shell: BufferGeometry | null = null;
    for (const o of [...assets.attachments.children]) {
      if (o.name === 'shell') { shell = (o as Mesh).geometry; continue; }
      const def = ATTACHMENTS.find((d) => d.id === o.name);
      if (!def) continue;
      const g = new Group();
      g.name = o.name;
      const src = o as Mesh;
      this.attRest.push({ geometry: src.geometry, rest: new Matrix4() });
      const mesh = new Mesh(src.geometry, this.attMaterial);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = o.name;
      const ghost = new Mesh(src.geometry, this.xray.shell);
      ghost.visible = false;
      ghost.renderOrder = 6;
      ghost.name = 'ghost';
      g.add(mesh, ghost);
      for (const c of o.children) {
        if ((c as Mesh).isMesh) {
          const gm = new Mesh((c as Mesh).geometry, this.glass.pick(c.name));
          gm.position.copy(c.position);
          gm.name = c.name;
          gm.renderOrder = 4;
          // метка голографа считается в осях оружия, поэтому поворот нужен свежий на каждый кадр
          if (c.name === 'glass_holo') gm.onBeforeRender = () => { (this.glass.holo.uniforms.uInv.value as Matrix3).setFromMatrix4(gm.matrixWorld).transpose(); };
          g.add(gm);
        } else {
          const p = new Object3D();
          p.name = c.name;
          p.position.copy(c.position);
          g.add(p);
          this.points.set(c.name, p);
        }
      }
      g.visible = false;
      this.body.add(g);
      this.mounted.set(def.id, { id: def.id, slot: def.slot, node: g, t: 0, target: 0, from: new Vector3(...def.from), clicked: true });
    }
    if (!shell) throw new Error('В attachments.glb нет гильзы');
    this.shellGeometry = shell;
    for (const p of this.parts.values()) this.maxOrder = Math.max(this.maxOrder, p.order);
    this.update(0);
  }

  private addPart(name: string, mesh: Mesh, rest: Vector3, data: Record<string, unknown>) {
    const node = new Group();
    node.name = name;
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    node.add(mesh);
    const inner = INNER.has(name);
    const gm = inner ? this.xray.inner : this.xray.shell;
    let ghost: Mesh;
    if (mesh instanceof InstancedMesh) {
      const im = new InstancedMesh(mesh.geometry, gm, mesh.count);
      im.instanceMatrix = mesh.instanceMatrix;
      ghost = im;
    } else ghost = new Mesh(mesh.geometry, gm);
    ghost.visible = false;
    ghost.name = 'ghost';
    ghost.renderOrder = inner ? 5 : 6;
    node.add(ghost);
    node.position.copy(rest);
    this.body.add(node);
    const d = (data.explode_dir as number[] | undefined) ?? [0, 0, 0];
    this.parts.set(name, { name, node, mesh, ghost, rest, dir: new Vector3(d[0], d[1], d[2]), dist: (data.explode_dist as number) ?? 0, order: (data.explode_order as number) ?? 0, inner, on: 1 });
  }

  bakeInputs() { return { rifle: this.rest, attachments: this.attRest }; }

  setAttachment(slot: Slot, id: string | null, instant = false) {
    if (this.slots[slot] === id) return;
    const old = this.slots[slot];
    this.slots[slot] = id;
    if (old) {
      const m = this.mounted.get(old)!;
      m.target = 0;
      if (instant) m.t = 0;
      if (!id && !instant) this.onClick('detach');
    }
    if (id) {
      const m = this.mounted.get(id)!;
      m.target = 1;
      m.clicked = instant;
      if (instant) m.t = 1;
    }
    this.dirty = true;
  }

  setStock(id: StockId, instant = false) {
    if (this.stock === id) return;
    this.stock = id;
    if (instant) for (const k in this.stockT) this.stockT[k as StockId] = k === id ? 1 : 0;
    else this.onClick('stock');
    this.dirty = true;
  }

  /** Локальный прогресс детали с задержкой по explode_order. */
  private partProgress(order: number) {
    const lag = 0.10;
    const span = 1 - lag * (this.maxOrder - 1);
    return ease(clamp01((this.explode - Math.max(0, order - 1) * lag) / span));
  }

  private offset(name: string, out: Vector3) {
    const p = this.parts.get(name);
    if (!p || !p.dist || this.explode <= 0) return out.set(0, 0, 0);
    return out.copy(p.dir).multiplyScalar(p.dist * this.partProgress(p.order));
  }

  /** Возвращает true, если что-то движется и нужен новый кадр. */
  update(dt: number): boolean {
    let busy = false;
    for (const m of this.mounted.values()) {
      if (m.t !== m.target) {
        const s = dt / (m.target ? 0.55 : 0.32);
        m.t = m.target > m.t ? Math.min(m.target, m.t + s) : Math.max(m.target, m.t - s);
        busy = true;
        if (m.target === 1 && !m.clicked && m.t > 0.80) { m.clicked = true; this.onClick('attach'); }
      }
    }
    for (const k in this.stockT) {
      const id = k as StockId;
      const target = id === this.stock ? 1 : 0;
      if (this.stockT[id] !== target) {
        this.stockT[id] = target ? Math.min(1, this.stockT[id] + dt / 0.55) : Math.max(0, this.stockT[id] - dt / 0.35);
        busy = true;
      }
    }
    this.pose();
    const d = this.dirty;
    this.dirty = false;
    return busy || d;
  }

  private v = new Vector3();
  private pose() {
    const x = this.xrayT;
    const solid = x < 0.999;
    const ghost = x > 0.001;
    const muzzleT = Math.max(...SLOTS.filter((s) => s === 'muzzle').map((s) => (this.slots[s] ? this.mounted.get(this.slots[s]!)!.t : 0)));
    for (const p of this.parts.values()) {
      const n = p.node;
      this.offset(p.name, this.v);
      n.position.copy(p.rest).add(this.v);
      n.scale.setScalar(1);
      n.visible = true;
      if (p.name === 'bolt_carrier') n.position.x -= this.bolt * 0.072;
      else if (p.name === 'bolt') n.position.x -= this.bolt * 0.072;
      else if (p.name === 'recoil_spring') n.scale.x = 1 - this.bolt * 0.44;
      else if (p.name === 'trigger') n.rotation.z = -this.trigger * 0.30;
      else if (p.name === 'selector') n.rotation.z = -this.selector * 0.16;
      else if (p.name === 'muzzle_default') { n.visible = muzzleT < 0.6; n.scale.setScalar(Math.max(0.001, 1 - muzzleT * 0.6)); }
      else if (p.name.startsWith('stock_')) {
        const t = this.stockT[p.name as StockId];
        n.visible = t > 0.001;
        n.position.x -= (1 - outBack(t)) * 0.30;
        n.scale.setScalar(Math.max(0.001, Math.min(1, t * 4)));
      }
      if (MAG_GROUP.has(p.name)) {
        n.position.y -= this.mag * 0.36;
        n.position.x += this.mag * 0.05;
        if (this.mag > 0.98) n.visible = false;
      }
      // внутренности в собранном виде не видны, лишние вызовы отрисовки не нужны
      if ((p.name === 'spring_guide' || p.name === 'mag_spring' || p.name === 'recoil_spring' || p.name === 'bolt') && this.explode < 0.001 && !ghost && this.bolt < 0.02) n.visible = n.visible && false;
      p.mesh.visible = solid;
      if (p.ghost) p.ghost.visible = ghost;
    }
    if (this.rounds) {
      const c = Math.max(0, Math.min(MAG_SIZE, this.ammo));
      this.rounds.count = c;
      (this.parts.get('rounds')!.ghost as InstancedMesh).count = c;
    }
    for (const m of this.mounted.values()) {
      const vis = m.t > 0.001;
      m.node.visible = vis;
      if (!vis) continue;
      const s = this.sockets.get(SLOT_SOCKET[m.slot])!;
      this.offset(SLOT_HOST[m.slot], this.v);
      m.node.position.copy(s).add(this.v).addScaledVector(m.from, 1 - outBack(m.t));
      m.node.scale.setScalar(Math.max(0.001, Math.min(1, m.t * 3.5)));
      for (const c of m.node.children) {
        if (c.name === 'ghost') c.visible = ghost;
        else if (c.name.startsWith('att_') && (c as Mesh).isMesh) c.visible = solid;
      }
    }
    this.u.uDissolve.value = this.attU.uDissolve.value = x;
    this.xray.setProgress(x);
  }

  /** Точка в координатах body: у надульника своя, иначе базовая. */
  muzzlePoint(out: Vector3) {
    const id = this.slots.muzzle;
    const p = id ? this.points.get(`${id}__fx_muzzle`) : null;
    if (p) return p.getWorldPosition(out);
    return this.body.localToWorld(out.copy(this.sockets.get('fx_muzzle')!));
  }

  /** Глаз для прицеливания через текущий прицел (координаты body). */
  adsPoint(out: Vector3) {
    const id = this.slots.sight;
    if (!id) return out.copy(this.sockets.get('cam_ads')!);
    return out.copy(this.points.get(`${id}__cam_ads`)!.position).add(this.sockets.get('socket_sight')!);
  }

  pick(ray: Raycaster): { name: string; hit: Intersection } | null {
    const list: Object3D[] = [];
    for (const p of this.parts.values()) if (p.node.visible) list.push(p.mesh.visible ? p.mesh : p.ghost!);
    for (const m of this.mounted.values()) if (m.node.visible && m.target) list.push(m.node.children[0]);
    const h = ray.intersectObjects(list, false)[0];
    if (!h) return null;
    const name = h.object.name === 'ghost' ? h.object.parent!.name : h.object.name;
    return { name, hit: h };
  }

  /** Края собранной винтовки по длине: приклад сзади, дуло или насадка спереди. От анимаций не зависит. */
  span(): { back: number; front: number } {
    const box = (g: BufferGeometry) => { if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox!; };
    const st = this.parts.get(this.stock)!;
    const back = st.rest.x + box(st.mesh.geometry).min.x;
    const nut = this.parts.get('muzzle_default')!;
    let front = nut.rest.x + box(nut.mesh.geometry).max.x;
    const id = this.slots.muzzle;
    if (id) front = Math.max(front, this.sockets.get(SLOT_SOCKET.muzzle)!.x + box((this.mounted.get(id)!.node.children[0] as Mesh).geometry).max.x);
    return { back, front };
  }

  bounds(name: string): Box3 {
    const o = this.parts.get(name)?.mesh ?? this.mounted.get(name)?.node.children[0];
    const b = new Box3();
    if (o) b.setFromObject(o);
    return b;
  }

  setAccent(c: Color) { this.u.uAccent.value.copy(c); this.attU.uAccent.value.copy(c); this.xray.setAccent(c); }

  invalidate() { this.dirty = true; }

  materials(): Material[] { return [this.material, this.attMaterial, this.xray.shell, this.xray.inner]; }
}

