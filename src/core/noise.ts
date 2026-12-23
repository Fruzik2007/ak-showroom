import { Data3DTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';

/** Бесшовный шум для микрорельефа и неровностей износа. R мелкий, G облака, B зерно. */
export function detailTexture(n = 512): DataTexture {
  const hash = (x: number, y: number, s: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const value = (x: number, y: number, p: number, s: number) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const m = (v: number) => ((v % p) + p) % p;
    const a = hash(m(ix), m(iy), s), b = hash(m(ix + 1), m(iy), s), c = hash(m(ix), m(iy + 1), s), d = hash(m(ix + 1), m(iy + 1), s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const fbm = (u: number, v: number, p: number, o: number, s: number) => { let k = 0.5, r = 0, t = 0; for (let i = 0; i < o; i++) { r += k * value(u * p, v * p, p, s + i); t += k; k *= 0.55; p *= 2; } return r / t; };
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = (y * n + x) * 4;
    const st = (q: number, k: number) => Math.min(255, Math.max(0, ((q - 0.5) * k + 0.5) * 255));
    data[i] = st(fbm(u, v, 32, 4, 1), 1.7);
    data[i + 1] = st(fbm(u, v, 5, 4, 11), 1.9);
    data[i + 2] = st(fbm(u, v, 128, 2, 21), 1.5);
    data[i + 3] = 255;
  }
  const t = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Решётка случайных чисел 64³ для узоров: значения в узлах, между ними видеокарта интерполирует сама. */
export function latticeTexture(n = 64): Data3DTexture {
  const d = new Uint8Array(n * n * n * 4);
  const step = (a: number, b: number) => Math.imul((a >>> 8) ^ b, 1103515245) >>> 0;
  for (let i = 0, z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    let a = x, b = y, c = z;
    for (let k = 0; k < 3; k++) [a, b, c] = [step(a, b), step(b, c), step(c, a)];
    d[i] = a >>> 24;
    d[i + 1] = b >>> 24;
    d[i + 2] = c >>> 24;
    d[i + 3] = 255;
  }
  const t = new Data3DTexture(d, n, n, n);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
