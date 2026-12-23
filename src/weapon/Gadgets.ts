/** Фонарик и лазер. Источник света есть в сцене всегда, выключенный просто имеет нулевую силу: так шейдеры не пересобираются. */
import { AdditiveBlending, Color, CylinderGeometry, Mesh, Object3D, Quaternion, Raycaster, ShaderMaterial, SpotLight, Vector3 } from 'three';
import { glowSprite } from '../scene/studio';
import type { Weapon } from './Weapon';

export class Gadgets {
  readonly spot = new SpotLight('#fff1d8', 0, 0, 0.27, 0.55, 2);
  readonly dot = glowSprite('#ff2a18', 0.03);
  solids: Object3D[] = [];
  flashlightPower = 16;
  /** Лазер в тире бьёт дальше, и точка крупнее, иначе её не видно. */
  far = 6;
  private beam: Mesh;
  private bm: ShaderMaterial;
  private ray = new Raycaster();
  private o = new Vector3();
  private d = new Vector3();
  private q = new Quaternion();
  private lampOn = 0;

  constructor(private weapon: Weapon) {
    this.spot.castShadow = true;
    this.spot.shadow.mapSize.set(1024, 1024);
    this.spot.shadow.camera.near = 0.03;
    this.spot.shadow.camera.far = 60;
    this.spot.shadow.bias = -0.0006;
    this.spot.shadow.radius = 3;
    this.spot.shadow.autoUpdate = false;
    weapon.body.add(this.spot, this.spot.target);
    const g = new CylinderGeometry(1, 1, 1, 8, 1, true);
    g.rotateZ(-Math.PI / 2);
    g.translate(0.5, 0, 0);
    this.bm = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uL: { value: 1 }, uK: { value: 0 } },
      vertexShader: 'varying float x; varying vec3 n,v; uniform float uL; void main(){ x=position.x*uL; vec4 mv=modelViewMatrix*vec4(position,1.0); n=normalize(normalMatrix*normal); v=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying float x; varying vec3 n,v; uniform float uK; void main(){ float e=pow(abs(dot(normalize(n),normalize(v))),2.0); gl_FragColor=vec4(vec3(1.0,.07,.035)*e*uK*(.22+.9*exp(-x*2.2)),1.0); }',
    });
    this.beam = new Mesh(g, this.bm);
    this.beam.frustumCulled = false;
    this.beam.visible = false;
    this.beam.renderOrder = 7;
    weapon.body.add(this.beam);
    this.dot.group.visible = false;
    this.dot.group.renderOrder = 9;
  }

  /** wantSurface: есть ли смысл выдвигать стальную плиту, чтобы было куда светить. */
  get active() { const s = this.weapon.slots; return !!s.laser || !!s.underbarrel; }

  update(dt: number, enabled: boolean): boolean {
    const w = this.weapon;
    const fl = w.mounted.get('att_flashlight')!;
    const la = w.mounted.get('att_laser')!;
    const lampGoal = enabled && fl.t > 0.8 ? 1 : 0;
    const before = this.lampOn;
    this.lampOn = lampGoal ? Math.min(1, this.lampOn + dt * 6) : Math.max(0, this.lampOn - dt * 9);
    const flick = this.lampOn > 0 && this.lampOn < 1 && lampGoal ? (Math.sin(this.lampOn * 40) > -0.2 ? 1 : 0.25) : 1;
    this.spot.intensity = this.flashlightPower * this.lampOn * flick;
    w.glass.flash.uniforms.uOn.value = this.lampOn;
    (w.glass.bulb.color as Color).setRGB(0.12 + 14 * this.lampOn, 0.11 + 12 * this.lampOn, 0.08 + 8.5 * this.lampOn);
    this.spot.shadow.autoUpdate = false;
    if (this.lampOn > 0) {
      const p = w.points.get('att_flashlight__fx_flashlight')!;
      this.o.copy(p.position).add(fl.node.position);
      this.spot.position.copy(this.o);
      this.spot.target.position.set(this.o.x + 1, this.o.y - 0.012, this.o.z);
      this.spot.shadow.needsUpdate = true;
    }
    const on = enabled && la.t > 0.85;
    this.beam.visible = this.dot.group.visible = on;
    if (on) {
      const p = w.points.get('att_laser__fx_laser')!;
      this.beam.position.copy(p.position).add(la.node.position);
      w.body.updateWorldMatrix(true, false);
      this.o.copy(this.beam.position).applyMatrix4(w.body.matrixWorld);
      w.body.getWorldQuaternion(this.q);
      this.d.set(1, 0, 0).applyQuaternion(this.q);
      this.ray.set(this.o, this.d);
      this.ray.far = this.far * 2;
      const hit = this.ray.intersectObjects(this.solids, false)[0];
      const L = hit ? hit.distance : this.far;
      const r = 0.0009;
      this.beam.scale.set(L, r, r);
      this.bm.uniforms.uL.value = L;
      this.bm.uniforms.uK.value = 1.5;
      this.dot.group.visible = !!hit;
      if (hit) {
        this.dot.group.position.copy(hit.point).addScaledVector(this.d, -0.004);
        this.dot.group.scale.setScalar(1 + L * 0.14);
      }
    }
    return before !== this.lampOn || on;
  }
}
