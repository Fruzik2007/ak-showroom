/** Тир в ангаре. Ствол смотрит вдоль +X, стрелок стоит в начале координат. Свет ламп посчитан в шейдере, поэтому сцена дешёвая. */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, FogExp2, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, Scene, SpotLight, SRGBColorSpace, TorusGeometry, Vector3, type Texture,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RANGE_CFG } from '../config/fire';

const HALL = { x0: -5, x1: 56, z: 5.2, h: 4.6 };
/** Сила каждой лампы: одна мигнула и умерла, две потускнели, поэтому свет в ангаре живой. */
const LAMPS = [1, 1, 0.35, 1, 0.9, 0.12, 1, 0.8, 1.25];

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, rx = 1, ry = 1): Texture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new CanvasTexture(cv);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}

const stain = (c: CanvasRenderingContext2D, n: number, R: number, a: number, dark: string) => {
  const { width: w, height: h } = c.canvas;
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = R * (0.3 + Math.random());
    for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      g.addColorStop(0, dark + Math.round(a * Math.random() * 255).toString(16).padStart(2, '0'));
      g.addColorStop(1, `${dark}00`);
      c.fillStyle = g;
      c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
};
const grain = (c: CanvasRenderingContext2D, n: number, a: number) => { const { width: w, height: h } = c.canvas; for (let i = 0; i < n; i++) { const v = Math.random() < 0.5 ? 0 : 255; c.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };

/** Бумажная мишень: собственный рисунок, кольца совпадают с зонами в fire.ts. */
export function drawTarget(c: CanvasRenderingContext2D, w: number, h: number) {
  const { board, rings } = RANGE_CFG;
  const k = w / board.w;
  c.fillStyle = '#d8ceb8';
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h / 2);
  const tone = ['#b8321f', '#ece3cf', '#26282b', '#33363a', '#d8ceb8', '#cabfa6'];
  for (let i = rings.length - 1; i >= 0; i--) {
    c.beginPath();
    c.arc(0, 0, rings[i][0] * k, 0, 7);
    c.fillStyle = tone[i] ?? '#d8ceb8';
    c.fill();
    c.lineWidth = Math.max(1, k * 0.0022);
    c.strokeStyle = i >= 2 && i <= 3 ? '#8d8a80' : '#4d4a42';
    c.stroke();
  }
  c.fillStyle = '#4d4a42';
  c.font = `700 ${k * 0.034}px "Sofia Sans Extra Condensed Variable", sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  rings.forEach(([r, p], i) => { if (i === 0) return; const m = (r + rings[i - 1][0]) / 2; c.fillStyle = i === 2 || i === 3 ? '#c9c4b6' : '#4d4a42'; for (const s of [-1, 1]) c.fillText(String(p), s * m * k, 0); });
  c.restore();
  c.strokeStyle = '#4d4a42';
  c.lineWidth = k * 0.004;
  c.strokeRect(k * 0.02, k * 0.02, w - k * 0.04, h - k * 0.04);
}

/** Добавляет в стандартный материал свет ламп по позиции точки. */
function lampLit(m: MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uLamps = { value: LAMPS };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp=(modelMatrix*vec4(transformed,1.0)).xyz; vWn=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; varying vec3 vWn; uniform float uLamps[${LAMPS.length}];`).replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
      { vec3 n=normalize(vWn)*faceDirection; float L=0.0; for(int i=0;i<${LAMPS.length};i++){ vec3 d=vec3(-2.0+float(i)*7.0,4.1,clamp(vWp.z,-1.9,1.9))-vWp; float q=dot(d,d); L+=uLamps[i]*(max(dot(n,d)/sqrt(q),0.0)*.85+.10)/(1.0+q*.34); }
        float ao=smoothstep(0.0,.9,vWp.y)*.35+.65; totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.0,.93,.80)*L*2.3*ao; }`);
  };
  m.customProgramCacheKey = () => 'lamp-v1';
  return m;
}

/** Ящик с развёрткой в метрах, чтобы текстура не растягивалась на длинных досках. */
const plank = (w: number, h: number, d: number) => {
  const g = new BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const X = Math.abs(n.getX(i)) > 0.5, Y = Math.abs(n.getY(i)) > 0.5;
    const [a, b] = X ? [d, h] : Y ? [w, d] : [w, h];
    const long = a >= b; // волокно вдоль длинной стороны
    const u = uv.getX(i) * a / 0.9, v = uv.getY(i) * b / 0.9;
    uv.setXY(i, long ? u : v, long ? v : u);
  }
  return g;
};
const at = (g: BufferGeometry, x: number, y: number, z: number, ry = 0, rz = 0) => { if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g.index ? g.toNonIndexed() : g; };

export interface TargetNode { d: number; z: number; y: number; group: Group; sway: number; swayV: number }

export class Range {
  readonly scene = new Scene();
  readonly targets: TargetNode[] = [];
  /** По ним ходит луч лазера. */
  readonly solids: Mesh[] = [];
  readonly backstopX = 53.4;

  constructor(env: Texture) {
    const sc = this.scene;
    sc.environment = env;
    sc.environmentIntensity = 0.85;
    sc.background = new Color('#0b0c0d');
    sc.fog = new FogExp2('#14161a', 0.013);

    const L = HALL.x1 - HALL.x0;
    const concrete = canvasTexture(1024, 1024, (c) => {
      c.fillStyle = '#6d6b66'; c.fillRect(0, 0, 1024, 1024); stain(c, 60, 180, 0.35, '#2b2a28'); stain(c, 26, 120, 0.25, '#a19c92'); grain(c, 9000, 0.10);
      c.strokeStyle = 'rgba(20,20,20,.55)'; c.lineWidth = 3; c.strokeRect(0, 0, 1024, 1024);
      for (let i = 0; i < 5; i++) { let x = Math.random() * 1024, y = Math.random() * 1024; c.strokeStyle = 'rgba(25,24,22,.5)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 16; k++) { x += (Math.random() - 0.5) * 60; y += 14 + Math.random() * 22; c.lineTo(x, y); } c.stroke(); }
    }, L / 3.4, (HALL.z * 2) / 3.4);
    const sheet = canvasTexture(512, 512, (c) => {
      for (let x = 0; x < 512; x += 32) { const g = c.createLinearGradient(x, 0, x + 32, 0); g.addColorStop(0, '#3a4442'); g.addColorStop(0.35, '#6f7b76'); g.addColorStop(0.6, '#59645f'); g.addColorStop(1, '#333c3a'); c.fillStyle = g; c.fillRect(x, 0, 32, 512); }
      stain(c, 26, 70, 0.5, '#5a2c14'); stain(c, 30, 110, 0.35, '#1c211f'); grain(c, 5000, 0.09);
      c.fillStyle = 'rgba(15,18,17,.6)'; c.fillRect(0, 0, 512, 4); for (let x = 16; x < 512; x += 64) { c.fillStyle = '#23292799'; c.beginPath(); c.arc(x, 14, 4, 0, 7); c.fill(); }
    }, L / 2.6, HALL.h / 2.3);
    const roofT = sheet.clone();
    roofT.repeat.set(L / 2.6, 4);
    roofT.needsUpdate = true;

    const floor = new Mesh(new PlaneGeometry(L, HALL.z * 2), lampLit(new MeshStandardMaterial({ map: concrete, roughness: 0.72, metalness: 0, envMapIntensity: 0.35 })));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((HALL.x0 + HALL.x1) / 2, 0, 0);
    const wallM = lampLit(new MeshStandardMaterial({ map: sheet, roughness: 0.6, metalness: 0.25, envMapIntensity: 0.25 }));
    const mk = (z: number) => { const w = new Mesh(new PlaneGeometry(L, HALL.h), wallM); w.position.set((HALL.x0 + HALL.x1) / 2, HALL.h / 2, z); w.rotation.y = z > 0 ? Math.PI : 0; return w; };
    const roof = new Mesh(new PlaneGeometry(L, HALL.z * 2), lampLit(new MeshStandardMaterial({ map: roofT, color: '#5a5f60', roughness: 0.8, envMapIntensity: 0.15 })));
    roof.rotation.x = Math.PI / 2;
    roof.position.set((HALL.x0 + HALL.x1) / 2, HALL.h, 0);
    sc.add(floor, mk(-HALL.z), mk(HALL.z), roof);

    // песчаный вал и шины в конце
    const sandT = canvasTexture(512, 512, (c) => { c.fillStyle = '#8a7350'; c.fillRect(0, 0, 512, 512); stain(c, 60, 60, 0.5, '#4d3d26'); stain(c, 40, 40, 0.4, '#b39c74'); grain(c, 12000, 0.14); }, 5, 2);
    const back = new Mesh(new PlaneGeometry(HALL.z * 2, HALL.h), lampLit(new MeshStandardMaterial({ map: sandT, roughness: 1, envMapIntensity: 0.1 })));
    back.rotation.y = -Math.PI / 2;
    back.position.set(this.backstopX, HALL.h / 2, 0);
    sc.add(back);

    // сталь: колонны, балки, рамы мишеней, стойки
    const steel: BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const x = -2 + i * 7 + 3.5;
      for (const s of [-1, 1]) steel.push(at(new BoxGeometry(0.22, HALL.h, 0.16), x, HALL.h / 2, s * (HALL.z - 0.08)));
      steel.push(at(new BoxGeometry(0.2, 0.26, HALL.z * 2), x, HALL.h - 0.13, 0));
    }
    const wood: BufferGeometry[] = [];
    const { board } = RANGE_CFG;
    const face = canvasTexture(660, 920, (c) => drawTarget(c, 660, 920));
    const paper = lampLit(new MeshStandardMaterial({ map: face, roughness: 0.85, envMapIntensity: 0.3 }));
    for (const t of RANGE_CFG.targets) {
      const y = RANGE_CFG.eye - 0.06;
      const g = new Group();
      g.position.set(t.d, y + board.h / 2 + 0.03, t.z); // ось качания сверху
      const p = new Mesh(new PlaneGeometry(board.w, board.h), paper);
      p.rotation.y = -Math.PI / 2;
      p.position.y = -board.h / 2 - 0.03;
      g.add(p);
      sc.add(g);
      this.solids.push(p);
      this.targets.push({ d: t.d, z: t.z, y, group: g, sway: 0, swayV: 0 });
      const top = y + board.h / 2 + 0.05;
      for (const s of [-1, 1]) wood.push(at(plank(0.06, top + 0.1, 0.06), t.d + 0.07, (top + 0.1) / 2, t.z + s * (board.w / 2 + 0.07)));
      wood.push(at(plank(0.06, 0.07, board.w + 0.34), t.d + 0.07, top + 0.02, t.z), at(plank(0.7, 0.06, 0.09), t.d + 0.07, 0.03, t.z - board.w / 2 - 0.07), at(plank(0.7, 0.06, 0.09), t.d + 0.07, 0.03, t.z + board.w / 2 + 0.07));
    }
    // огневой рубеж: стол, доски, разделители
    wood.push(at(plank(0.62, 0.05, HALL.z * 2 - 1.2), 1.15, 0.92, 0));
    for (let z = -4; z <= 4; z += 2) { steel.push(at(new BoxGeometry(0.05, 0.9, 0.05), 0.92, 0.45, z), at(new BoxGeometry(0.05, 0.9, 0.05), 1.38, 0.45, z)); }
    for (const [x, z, r] of [[3.4, -4.1, 0.2], [4.6, 4.2, -0.3], [18, -4.3, 0.1], [31, 4.2, 0.4], [40, -4.2, 0.2]]) wood.push(at(plank(0.8, 0.7, 0.8), x, 0.35, z, r), at(plank(0.62, 0.5, 0.62), x + 0.06, 0.95, z + 0.03, r + 0.35));
    const woodT = canvasTexture(256, 256, (c) => { c.fillStyle = '#6a5139'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 140; i++) { c.fillStyle = `rgba(${36 + Math.random() * 40},${24 + Math.random() * 26},14,${Math.random() * 0.32})`; c.fillRect(0, Math.random() * 256, 256, 1 + Math.random() * 3); } grain(c, 1500, 0.1); });
    sc.add(new Mesh(mergeGeometries(steel), lampLit(new MeshStandardMaterial({ color: '#565c5e', roughness: 0.55, metalness: 0.4, envMapIntensity: 0.3 }))));
    sc.add(new Mesh(mergeGeometries(wood), lampLit(new MeshStandardMaterial({ map: woodT, roughness: 0.85, envMapIntensity: 0.25 }))));
    const tires: BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) tires.push(at(new TorusGeometry(0.42, 0.17, 10, 22), this.backstopX - 0.35 + (k % 2) * 0.05, 0.52 + k * 0.95, -4.6 + i * 1.15, Math.PI / 2));
    for (const [x, z] of [[2.6, -4.3], [2.6, 4.4]]) for (let k = 0; k < 3; k++) { const g = new TorusGeometry(0.36, 0.15, 10, 22); g.rotateX(Math.PI / 2); tires.push(at(g, x, 0.15 + k * 0.29, z)); }
    for (const [x, z] of [[8, 4.3], [22, 4.3], [36, -4.3]]) { const g = new CylinderGeometry(0.3, 0.3, 0.9, 20); tires.push(at(g, x, 0.45, z)); }
    sc.add(new Mesh(mergeGeometries(tires), lampLit(new MeshStandardMaterial({ color: '#1d1f20', roughness: 0.8, envMapIntensity: 0.4 }))));

    // лампы
    const lamps: BufferGeometry[] = [];
    LAMPS.forEach((k, i) => { if (k > 0.2) lamps.push(at(new BoxGeometry(0.16, 0.05, 4.2), -2 + i * 7, 4.2, 0)); });
    sc.add(new Mesh(mergeGeometries(lamps), new MeshBasicMaterial({ color: new Color(5.4, 5.0, 4.2), fog: false })));

    // таблички дистанций
    for (const t of RANGE_CFG.targets) {
      const tex = canvasTexture(256, 128, (c) => { c.fillStyle = '#c79a2d'; c.fillRect(0, 0, 256, 128); stain(c, 12, 60, 0.5, '#4a2c12'); c.fillStyle = '#17181a'; c.font = '800 118px "Sofia Sans Extra Condensed Variable", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${t.d} м`, 128, 70); });
      const m = new Mesh(new PlaneGeometry(0.62, 0.31), lampLit(new MeshStandardMaterial({ map: tex, roughness: 0.6 })));
      m.rotation.y = -Math.PI / 2;
      m.position.set(t.d + 0.03, RANGE_CFG.eye + 0.78, t.z);
      sc.add(m);
    }
    sc.add(new HemisphereLight('#c8d2dc', '#4c4438', 0.55));
    const key = new SpotLight('#fff0d6', 26, 0, 0.9, 0.8, 2);
    key.position.set(-0.6, 4.0, 1.2);
    key.target.position.set(0.7, 1.4, 0);
    sc.add(key, key.target);
    sc.traverse((o) => { if (o instanceof Mesh) { o.updateMatrixWorld(); if (!this.solids.includes(o)) o.matrixAutoUpdate = false; } });
    this.solids.push(back, floor);
  }

  hitTarget(i: number, k: number) { this.targets[i].swayV += 0.5 * k; }

  update(dt: number): boolean {
    let busy = false;
    for (const t of this.targets) {
      if (t.sway === 0 && t.swayV === 0) continue;
      t.swayV += (-55 * t.sway - 3.2 * t.swayV) * dt;
      t.sway += t.swayV * dt;
      if (Math.abs(t.sway) < 1e-4 && Math.abs(t.swayV) < 1e-3) t.sway = t.swayV = 0;
      t.group.rotation.z = t.sway;
      busy = true;
    }
    return busy;
  }

  /** Полёт пули: прямая плюс небольшая просадка. Возвращает первую поверхность. */
  trace(from: Vector3, dir: Vector3, velocity: number, out: Vector3): { target: number; time: number } {
    const drop = (d: number) => 0.5 * RANGE_CFG.gravity * (d / velocity) ** 2;
    const zero = RANGE_CFG.zero;
    const reach = (x: number) => {
      const k = (x - from.x) / dir.x;
      out.copy(from).addScaledVector(dir, k);
      out.y += drop(zero) * (k / zero) - drop(k); // пристрелка на 25 м
      return k;
    };
    if (dir.x > 0.05) {
      for (let i = 0; i < this.targets.length; i++) {
        const t = this.targets[i];
        const k = reach(t.d);
        if (Math.abs(out.y - t.y) < RANGE_CFG.board.h / 2 && Math.abs(out.z - t.z) < RANGE_CFG.board.w / 2) { out.x = t.d - 0.004; return { target: i, time: k / velocity }; }
      }
      const k = reach(this.backstopX);
      if (out.y > 0 && out.y < HALL.h && Math.abs(out.z) < HALL.z) { out.x = this.backstopX - 0.01; return { target: -1, time: k / velocity }; }
    }
    return { target: -2, time: 0 };
  }
}
