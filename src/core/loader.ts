/** Загрузка всех ресурсов с честным прогрессом по байтам. */
import { LinearFilter, LinearMipmapLinearFilter, NearestFilter, NoColorSpace, Texture, type Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = import.meta.env.BASE_URL;
const FILES = {
  rifle: 'models/rifle.glb', attachments: 'models/attachments.glb',
  rifle_normal: 'textures/rifle_normal.webp', rifle_masks: 'textures/rifle_masks.webp', rifle_id: 'textures/rifle_id.png',
  att_normal: 'textures/att_normal.webp', att_masks: 'textures/att_masks.webp', att_id: 'textures/att_id.png',
} as const;
type Key = keyof typeof FILES;

/** Запасной вес файла, если сервер не прислал Content-Length (gzip на GitHub Pages). */
const APPROX: Record<Key, number> = { rifle: 1.16e6, attachments: 0.77e6, rifle_normal: 1.9e6, rifle_masks: 0.57e6, rifle_id: 3.4e4, att_normal: 1.78e6, att_masks: 0.49e6, att_id: 3.3e4 };

export interface Assets { rifle: Group; attachments: Group; tex: Record<Exclude<Key, 'rifle' | 'attachments'>, Texture> }

async function fetchBytes(url: string, on: (n: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Не удалось загрузить ${url}: ${res.status}`);
  const rd = res.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value);
    n += value.length;
    on(n);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out.buffer;
}

export async function loadAssets(onProgress: (k: number) => void): Promise<Assets> {
  const keys = Object.keys(FILES) as Key[];
  const got: Partial<Record<Key, number>> = {};
  const total = keys.reduce((s, k) => s + APPROX[k], 0);
  let shown = 0;
  const tick = () => {
    const k = keys.reduce((s, q) => s + Math.min(got[q] ?? 0, APPROX[q]), 0) / total;
    shown = Math.max(shown, k);
    onProgress(Math.min(1, shown));
  };
  const gltf = new GLTFLoader();
  gltf.setMeshoptDecoder(MeshoptDecoder);
  const out: Record<string, Group | Texture> = {};
  await Promise.all(keys.map(async (k) => {
    const buf = await fetchBytes(BASE + FILES[k], (n) => { got[k] = n; tick(); });
    got[k] = APPROX[k];
    tick();
    if (k === 'rifle' || k === 'attachments') {
      out[k] = (await gltf.parseAsync(buf, '')).scene;
      return;
    }
    const type = FILES[k].endsWith('png') ? 'image/png' : 'image/webp';
    const bmp = await createImageBitmap(new Blob([buf], { type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' });
    const t = new Texture(bmp as unknown as HTMLImageElement);
    t.flipY = false;
    t.colorSpace = NoColorSpace;
    const id = k.endsWith('_id');
    t.generateMipmaps = !id;
    t.minFilter = id ? NearestFilter : LinearMipmapLinearFilter;
    t.magFilter = id ? NearestFilter : LinearFilter;
    t.needsUpdate = true;
    out[k] = t;
  }));
  const { rifle, attachments, ...tex } = out as unknown as { rifle: Group; attachments: Group } & Assets['tex'];
  return { rifle, attachments, tex };
}

