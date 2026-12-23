/** Кэш скинов: в памяти активный и два последних. Смена идёт волной от дула к прикладу. */
import { DataTexture, RGBAFormat, WebGLRenderer, type Texture } from 'three';
import { ATTACHMENT_SKIN, SKINS, type SkinDef } from '../config/skins';
import type { Assets } from '../core/loader';
import { latticeTexture } from '../core/noise';
import { applySkinSide } from '../weapon/material';
import type { Weapon } from '../weapon/Weapon';
import { marksTexture } from './graphics';
import { SkinBaker, type SkinSet } from './SkinBaker';

const KEEP = 3;
const WAVE = 0.6;

export class SkinManager {
  current: SkinDef | null = null;
  private baker: SkinBaker;
  private cache: { key: string; set: SkinSet }[] = [];
  private wave = -1;
  private job = 0;
  private next: { def: SkinDef; set: SkinSet } | null = null;
  onWave: (def: SkinDef) => void = () => undefined;

  constructor(private r: WebGLRenderer, private weapon: Weapon, assets: Assets, detail: Texture, private size: number) {
    const black = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat);
    black.needsUpdate = true;
    const marks = marksTexture();
    const noise = latticeTexture();
    const inputs = weapon.bakeInputs();
    this.baker = new SkinBaker(r, { normal: assets.tex.rifle_normal, masks: assets.tex.rifle_masks, id: assets.tex.rifle_id }, marks, black, noise, size, true);
    this.baker.init(inputs.rifle);
    weapon.u.tWear.value = this.baker.wear.texture;
    weapon.u.tId.value = assets.tex.rifle_id;
    weapon.u.tDetail.value = weapon.attU.tDetail.value = detail;
    const ab = new SkinBaker(r, { normal: assets.tex.att_normal, masks: assets.tex.att_masks, id: assets.tex.att_id }, marks, black, noise, Math.min(size, 2048), false);
    ab.init(inputs.attachments);
    weapon.attU.tWear.value = ab.wear.texture;
    weapon.attU.tId.value = assets.tex.att_id;
    void ab.bake(ATTACHMENT_SKIN).then((s) => {
      if (!s) return;
      applySkinSide(weapon.attU, weapon.attMaterial, 'A', s, ATTACHMENT_SKIN);
      applySkinSide(weapon.attU, weapon.attMaterial, 'B', s, ATTACHMENT_SKIN);
      ab.freeWorkingSet();
    });
  }

  /** Фоновая сборка всех узоров по одному, с паузами: не мешает кадрам и убирает задержку первого выбора. */
  async warm() {
    for (const p of new Set(SKINS.map((s) => s.pattern))) {
      await this.baker.compile(p);
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  private key(d: SkinDef) { return d.id === 'custom' ? `custom:${d.pattern}:${d.colors.join()}:${d.scale}:${d.gloss}:${d.seed}` : d.id; }

  private touch(key: string) {
    const i = this.cache.findIndex((c) => c.key === key);
    if (i < 0) return null;
    const [c] = this.cache.splice(i, 1);
    this.cache.push(c);
    return c.set;
  }

  private evict() {
    const live = new Set([this.weapon.u.tAlbA.value, this.weapon.u.tAlbB.value]);
    while (this.cache.length > KEEP) {
      const i = this.cache.findIndex((c) => !live.has(c.set.albedo));
      if (i < 0) break;
      this.cache.splice(i, 1)[0].set.rt.dispose();
    }
  }

  /** tick === null: мгновенно, без волны (загрузка, скриншоты). */
  async select(def: SkinDef, tick: (() => Promise<void>) | null, instant = false): Promise<boolean> {
    const job = ++this.job;
    const key = this.key(def);
    let set = this.touch(key);
    if (!set) {
      set = await this.baker.bake(def, tick ?? undefined, () => job !== this.job);
      if (!set) return false;
      this.cache.push({ key, set });
      if (job !== this.job) { this.evict(); return false; }
    }
    this.current = def;
    const { u, material } = this.weapon;
    if (instant || !u.tAlbA.value) {
      applySkinSide(u, material, 'A', set, def);
      applySkinSide(u, material, 'B', set, def);
      u.uWave.value = 0;
      this.wave = -1;
      this.next = null;
    } else {
      if (this.next && this.wave >= 0) this.commit(); // прерванная волна: недокрашенный скин становится основой
      applySkinSide(u, material, 'B', set, def);
      this.next = { def, set };
      this.wave = 0;
    }
    this.evict();
    this.onWave(def);
    return true;
  }

  private commit() {
    if (!this.next) return;
    applySkinSide(this.weapon.u, this.weapon.material, 'A', this.next.set, this.next.def);
    this.weapon.u.uWave.value = 0;
    this.wave = -1;
    this.next = null;
    this.evict();
  }

  update(dt: number): boolean {
    if (this.wave < 0) return false;
    this.wave += dt / WAVE;
    if (this.wave >= 1) this.commit();
    else this.weapon.u.uWave.value = this.wave;
    return true;
  }

  get cached() { return this.cache.map((c) => c.key); }
  get textureSize() { return this.size; }
  get renderer() { return this.r; }
}
