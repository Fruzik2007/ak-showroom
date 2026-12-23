/** Карта отражений: маленькая сцена из светящихся софтбоксов, свёрнутая через PMREMGenerator. Отвечает за блики на металле. */
import { BackSide, Color, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer, type Texture } from 'three';

interface Box { p: [number, number, number]; s: [number, number]; c: string; i: number; /** ширина мягкого края, доля стороны */ soft?: number }

const STUDIO: Box[] = [
  { p: [-1.8, 0.1, 5.4], s: [7.5, 3.4], c: '#c9d6ea', i: 1.25, soft: 0.5 },   // широкая тусклая стена: градиент на плоских боковинах
  { p: [1.8, 0.1, -5.4], s: [7.5, 3.4], c: '#e6d8c8', i: 1.0, soft: 0.5 },
  { p: [0.2, 4.2, 1.2], s: [5.6, 0.95], c: '#fff6ea', i: 15 },       // длинный верхний софтбокс: линия света вдоль ствола
  { p: [-0.6, 4.2, -1.5], s: [4.6, 0.5], c: '#e4eeff', i: 9 },
  { p: [2.9, 2.1, 3.6], s: [1.5, 1.7], c: '#fff1df', i: 7 },          // ключевые панели спереди с тёмными промежутками
  { p: [0.7, 2.3, 4.4], s: [1.3, 1.5], c: '#fff4e6', i: 5.5 },
  { p: [-2.6, 1.7, 3.9], s: [1.0, 1.9], c: '#dfeaff', i: 4.2 },
  { p: [-4.4, 1.0, -2.6], s: [0.7, 3.4], c: '#8fbcff', i: 13 },       // холодный контровой
  { p: [4.6, 1.2, -2.4], s: [0.7, 3.2], c: '#ffb887', i: 11 },        // тёплый контровой
  { p: [0.8, 2.2, -4.4], s: [2.6, 1.0], c: '#eef3ff', i: 4.5 },       // чтобы левый борт не проваливался
  { p: [-2.4, 1.9, -4.0], s: [1.1, 1.3], c: '#fff0e0', i: 3.6 },
  { p: [0, -1.5, 4.6], s: [6.0, 0.22], c: '#cfe0ff', i: 2.2 },        // тонкая линия снизу
  { p: [0, -1.5, -4.6], s: [6.0, 0.22], c: '#ffe2cf', i: 1.8 },
];

const RANGE: Box[] = [
  ...[-3, -1, 1, 3].map((x): Box => ({ p: [x * 1.4, 3.6, 0], s: [0.5, 4.6], c: '#fff2dc', i: 9 })),
  { p: [5, 1.6, 0], s: [4.5, 1.6], c: '#cfe2ff', i: 1.6 },
  { p: [-5, 0.8, 0], s: [3.0, 1.0], c: '#ffd9b0', i: 0.8 },
];

function build(boxes: Box[], top: string, mid: string, low: string) {
  const sc = new Scene();
  const dome = new Mesh(
    new SphereGeometry(9, 48, 24),
    new ShaderMaterial({
      side: BackSide, depthWrite: false,
      uniforms: { a: { value: new Color(top) }, b: { value: new Color(mid) }, c: { value: new Color(low) } },
      vertexShader: 'varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 v; uniform vec3 a,b,c; void main(){ float y=normalize(v).y; vec3 k=mix(b,a,smoothstep(0.0,0.8,y)); k=mix(k,c,smoothstep(0.0,-0.35,y)); gl_FragColor=vec4(k,1.0); }',
    }),
  );
  sc.add(dome);
  for (const b of boxes) {
    // мягкий край: панель чуть темнеет к границе, иначе в хроме видны вырезанные прямоугольники
    const m = new ShaderMaterial({
      uniforms: { c: { value: new Color(b.c).multiplyScalar(b.i) }, k: { value: b.soft ?? 0.1 } }, transparent: true, side: 2,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float k; void main(){ vec2 e=min(u,1.0-u); float a=smoothstep(0.0,k,e.x)*smoothstep(0.0,k,e.y); float h=1.0-0.35*length(u-0.5); gl_FragColor=vec4(c*h,a); }',
    });
    const q = new Mesh(new PlaneGeometry(...b.s), m);
    q.position.set(...b.p);
    q.lookAt(new Vector3(0, 0, 0));
    sc.add(q);
  }
  return sc;
}

export function makeEnvironment(r: WebGLRenderer, kind: 'studio' | 'range', size = 512): Texture {
  const pm = new PMREMGenerator(r);
  const sc = kind === 'studio' ? build(STUDIO, '#15181d', '#1a1d23', '#07080a') : build(RANGE, '#2a2c2e', '#3a3a38', '#1d1b18');
  const rt = pm.fromScene(sc, kind === 'studio' ? 0.006 : 0.02, 0.05, 30, { size });
  pm.dispose();
  sc.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
  return rt.texture;
}
