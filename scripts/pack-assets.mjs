// Сжатие: dedup -> prune -> meshopt (без optimize/join/flatten) и упаковка запечённых карт.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, reorder, quantize, weld } from '@gltf-transform/functions';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { existsSync, mkdirSync, statSync } from 'node:fs';

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
mkdirSync('public/models', { recursive: true });
mkdirSync('public/textures', { recursive: true });
const kb = (p) => `${(statSync(p).size / 1024).toFixed(0)} КБ`;

for (const n of ['rifle', 'attachments']) {
  const src = `blender/out/${n}.raw.glb`;
  if (!existsSync(src)) continue;
  const doc = await io.read(src);
  // Позиции не квантуем: квантование сдвигает трансформации узлов, а в них точки вращения деталей.
  await doc.transform(
    dedup(),
    prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }),
    weld(),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = `public/models/${n}.glb`;
  await io.write(out, doc);
  console.log(`${out}: ${kb(src)} -> ${kb(out)}`);
}

for (const k of ['rifle', 'att']) {
  const f = (m) => `blender/out/${k}_${m}.png`;
  if (!existsSync(f('normal'))) continue;
  const o = (m, e) => `public/textures/${k}_${m}.${e}`;
  await sharp(f('normal')).removeAlpha().webp({ nearLossless: true, quality: 40, effort: 6 }).toFile(o('normal', 'webp'));
  await sharp(f('masks')).removeAlpha().webp({ quality: 88, smartSubsample: true, effort: 6 }).toFile(o('masks', 'webp'));
  // ID: без сглаживания и потерь
  await sharp(f('id')).removeAlpha().extractChannel(0).png({ palette: false, compressionLevel: 9 }).toFile(o('id', 'png'));
  for (const [m, e] of [['normal', 'webp'], ['masks', 'webp'], ['id', 'png']]) console.log(`${o(m, e)}: ${kb(o(m, e))}`);
}
