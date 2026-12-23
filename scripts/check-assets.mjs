// Проверка после сжатия: узлы на месте, extras сохранились, бюджеты соблюдены.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.error('  ОШИБКА:', m); } };
const tris = (mesh) => mesh.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0);

const PARTS = ['receiver', 'dust_cover', 'bolt_carrier', 'bolt', 'recoil_spring', 'spring_guide', 'trigger', 'selector', 'barrel', 'gas_tube', 'gas_block', 'front_sight',
  'rear_sight', 'rail', 'handguard', 'grip', 'stock_wood', 'stock_shovel', 'stock_tactical', 'magazine', 'mag_tape', 'mag_spring', 'muzzle_default',
  ...Array.from({ length: 30 }, (_, i) => `round_${String(i).padStart(2, '0')}`)];
const EMPTIES = ['socket_sight', 'socket_muzzle', 'socket_underbarrel', 'socket_laser', 'fx_muzzle', 'fx_eject', 'cam_fpv', 'cam_ads'];
const ATT = { att_sight_holo: ['cam_ads', 'reticle'], att_sight_wire: ['cam_ads', 'reticle'], att_sight_8x: ['cam_ads', 'reticle', 'scope_cam'], att_muzzle_brake: ['fx_muzzle'],
  att_muzzle_supp: ['fx_muzzle'], att_muzzle_home: ['fx_muzzle'], att_flashlight: ['fx_flashlight'], att_laser: ['fx_laser'] };

const rifle = await io.read('public/models/rifle.glb');
const nodes = new Map(rifle.getRoot().listNodes().map((n) => [n.getName(), n]));
let total = 0;
for (const n of PARTS) {
  const nd = nodes.get(n);
  ok(nd?.getMesh(), `нет детали ${n}`);
  if (!nd?.getMesh()) continue;
  total += tris(nd.getMesh());
  const e = nd.getExtras();
  ok(Array.isArray(e.explode_dir) && typeof e.explode_dist === 'number' && typeof e.explode_order === 'number', `extras у ${n}`);
  ok(nd.getMesh().listPrimitives().length === 1, `${n}: больше одного примитива`);
  if (!n.startsWith('round_')) ok(nd.getRotation().every((v, i) => Math.abs(v - (i === 3 ? 1 : 0)) < 1e-4), `${n}: повёрнут, объектные нормали будут неверны`);
}
for (const n of EMPTIES) ok(nodes.has(n), `нет точки ${n}`);
console.log(`Винтовка: ${total} треугольников (вместе с тремя прикладами)`);
ok(total >= 60000 && total <= 90000, 'бюджет винтовки 60–90 тыс.');

const att = await io.read('public/models/attachments.glb');
const an = new Map(att.getRoot().listNodes().map((n) => [n.getName(), n]));
for (const [n, pts] of Object.entries(ATT)) {
  const nd = an.get(n);
  ok(nd?.getMesh(), `нет обвеса ${n}`);
  if (!nd) continue;
  let t = 0;
  nd.traverse((c) => { if (c.getMesh()) t += tris(c.getMesh()); });
  ok(t <= 12000, `${n}: ${t} треугольников, бюджет 12000`);
  for (const p of pts) ok(an.has(`${n}__${p}`), `нет точки ${n}__${p}`);
  console.log(`${n}: ${t}`);
}
const sh = tris(an.get('shell').getMesh());
ok(sh <= 300, `гильза ${sh}`);
const size = ['rifle', 'attachments'].reduce((s, n) => s + statSync(`public/models/${n}.glb`).size, 0) / 1048576;
console.log(`GLB: ${size.toFixed(2)} МБ`);
ok(size <= 8, 'GLB больше 8 МБ');
for (const k of ['rifle', 'att']) {
  const { data } = await sharp(readFileSync(`public/textures/${k}_id.png`)).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const set = new Set(data);
  ok([...set].every((v) => v % 20 === 0 && v <= 220), `${k}_id: посторонние значения, карта сглажена`);
  console.log(`${k}_id: зоны ${[...set].map((v) => v / 20).sort((a, b) => a - b).join(' ')}`);
}
console.log(bad ? `Ошибок: ${bad}` : 'Ассеты в порядке');
process.exit(bad ? 1 : 0);
