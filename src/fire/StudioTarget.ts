/** Стальная плита, которая поднимается из пола студии: на ней видны попадания, точка лазера и пятно фонарика. */
import { BoxGeometry, CanvasTexture, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
import { approach } from '../core/state';
import { FLOOR_Y } from '../scene/studio';
import { Spring } from './Spring';

export const PLATE_X = 1.36;

function face() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#77797c';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 60; g.fillStyle = `rgba(${v},${v},${v + 4},${Math.random() * 0.2})`; g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 60, 1); }
  const ring = (r: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(256, 256, r, 0, 7); g.fill(); };
  ring(214, '#d9d5cb'); ring(168, '#b4382b'); ring(122, '#d9d5cb'); ring(76, '#b4382b'); ring(32, '#efece4');
  g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 90; i++) { const v = 150 + Math.random() * 80; g.fillStyle = `rgba(${v},${v - 14},${v - 30},.35)`; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 16, 0, 7); g.fill(); }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class StudioTarget {
  readonly group = new Group();
  readonly plate: Mesh;
  private swing = new Spring(180, 6);
  up = 0;

  constructor() {
    const steel = new MeshStandardMaterial({ color: '#4a4d52', metalness: 0.9, roughness: 0.42 });
    const paint = new MeshStandardMaterial({ map: face(), metalness: 0.25, roughness: 0.5 });
    this.plate = new Mesh(new BoxGeometry(0.014, 0.40, 0.40), [steel, paint, steel, steel, steel, steel]);
    this.plate.castShadow = this.plate.receiveShadow = true;
    const post = new Mesh(new CylinderGeometry(0.011, 0.011, 0.5, 14), steel);
    post.position.set(0.02, -0.24, 0);
    this.group.add(this.plate, post);
    this.group.position.set(PLATE_X, 0, 0);
    this.group.visible = false;
  }

  hit() { this.swing.kick(-0.55); }

  update(dt: number, want: boolean): boolean {
    const was = this.up;
    this.up = approach(this.up, want ? 1 : 0, dt / 0.8);
    const e = 1 - Math.pow(1 - this.up, 3);
    this.group.visible = this.up > 0.001;
    this.group.position.y = (1 - e) * (FLOOR_Y - 0.24);
    this.group.rotation.z = this.swing.update(Math.min(dt, 0.1)) * 0.25;
    return was !== this.up || this.swing.active;
  }

  /** Куда попала пуля, летящая вдоль ствола. */
  impact(from: Vector3, dir: Vector3, out: Vector3): boolean {
    if (this.up < 0.98 || dir.x <= 0) return false;
    const x = PLATE_X - 0.0075;
    out.copy(from).addScaledVector(dir, (x - from.x) / dir.x);
    return Math.abs(out.y - this.group.position.y) < 0.2 && Math.abs(out.z) < 0.2;
  }
}
