// Рендер винтовки с настоящими шейдерами сайта, но без браузера: Blender запускает GLSL скинов на видеокарте и рисует результат в Cycles.
// node scripts/skinlab.mjs [--skin classic] [--wear 0] [--views side,front34,detail,explode,ads,fpv] [--sight 1] [--out renders/final]
import { rolldown } from 'rolldown';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const TMP = 'blender/out/lab';
mkdirSync(TMP, { recursive: true });
writeFileSync(`${TMP}/entry.ts`, `export * from '../../../src/config/skins'; export * from '../../../src/config/zones'; export { NOISE, PATTERNS } from '../../../src/skins/glsl';
export { GFX } from '../../../src/skins/graphics'; export { latticeTexture, detailTexture } from '../../../src/core/noise'; export { Color } from 'three';`);
const b = await rolldown({ input: `${TMP}/entry.ts`, platform: 'node' });
await b.write({ file: `${TMP}/entry.mjs`, format: 'esm', codeSplitting: false });
await b.close();
const m = await import(`${pathToFileURL(process.cwd())}/${TMP}/entry.mjs`);

/** Достаёт шаблонную строку из исходника и подставляет в неё те же константы, что и сайт. */
const template = (file, name, scope) => {
  const src = readFileSync(file, 'utf8');
  const a = src.indexOf('`', src.indexOf(`const ${name} = `)) + 1;
  let i = a;
  for (let depth = 0; i < src.length; i++) { if (src[i] === '$' && src[i + 1] === '{') depth++; else if (depth && src[i] === '}') depth--; else if (!depth && src[i] === '`') break; }
  return new Function(...Object.keys(scope), `return \`${src.slice(a, i)}\``)(...Object.values(scope));
};
const scope = { ZONE_COUNT: m.ZONE_COUNT, NOISE: m.NOISE, PATTERNS: m.PATTERNS, GFX: m.GFX };
const BK = 'src/skins/SkinBaker.ts';
scope.COMMON = template(BK, 'COMMON', scope);
const skinSrc = template(BK, 'SKIN_FRAG', scope);
const wearSrc = template(BK, 'WEAR_FRAG', scope);
const main = template('src/weapon/material.ts', 'MAIN', scope);

const f = (x) => Number(x).toFixed(6);
const col = (h) => { const c = new m.Color(h); return `vec3(${f(c.r)},${f(c.g)},${f(c.b)})`; };
/** Объявления uniform, in, out и точности заменяются: в Blender интерфейс шейдера задаётся отдельно. */
const strip = (s) => s.replace(/^\s*precision .*$/gm, '').replace(/uniform [^;]+;[^\n]*/g, '').replace(/^\s*in vec2 vUv;/gm, '').replace(/layout\(location=\d\) out vec4 \w+;/g, '');
function pack(d, marks) {
  const Z = m.ZONES.map((z) => d.zones[z] ?? m.BASE_ZONES[z]);
  const n = Z.length;
  const head = `#define P_${d.pattern}
const vec3 uZC[${n}]=vec3[${n}](${Z.map((l) => col(l.c)).join(',')}); const vec4 uZM[${n}]=vec4[${n}](${Z.map((l) => `vec4(${f(l.r)},${f(l.m)},${f(l.coat ?? 0)},${f(l.p ?? 0)})`).join(',')});
const vec3 uC0=${col(d.colors[0])},uC1=${col(d.colors[1])},uC2=${col(d.colors[2])},uC3=${col(d.colors[3])}; const float uScale=${f(1 / d.scale)},uGloss=${f(d.gloss)},uSeed=${f(d.seed)},uMarks=0.0;
`;
  const kinds = m.ZONES.map((z) => m.WEAR_KIND[d.wear?.[z] ?? m.BASE_WEAR[z]]);
  const w = Number(arg('wear', '0'));
  const wearHead = `#define texture2D texture
const int uKindA[${n}]=int[${n}](${kinds}); const int uKindB[${n}]=int[${n}](${kinds}); const vec3 uBareA=${col(d.bare ?? '#b3b0aa')},uBareB=uBareA,uAccent=vec3(1);
const vec3 uCoat=vec3(0),uCoatB=vec3(0); const float uWear=${f(w)},uWave=0.0,uDissolve=0.0,uHeat=0.0,uEmisA=${f(d.emissive ?? 0)},uEmisB=0.0;
void main(){ vec3 totalEmissiveRadiance=vec3(0); vec4 diffuseColor=vec4(1);
${main}
oAlb=vec4(kc,coat); oOrm=vec4(kOrm.r,clamp(kr,.03,1.0),clamp(km,0.0,1.0),1); oNrm=vec4(kDel,1); oEm=vec4(totalEmissiveRadiance,1); }`;
  const cc = d.clearcoat ?? { amount: 0.75, rough: 0.16 };
  return { id: d.id, skin: head + strip(skinSrc), order: head + strip(wearSrc), wear: wearHead, coat: cc.amount, coatRough: cc.rough + w * 0.35, marks };
}
const dump = (t, file) => writeFileSync(`${TMP}/${file}`, t.image.data);
dump(m.latticeTexture(), 'noise.bin');
dump(m.detailTexture(), 'detail.bin');
const skins = arg('skin', 'classic').split(',').map((id) => m.SKINS.find((s) => s.id === id) ?? (() => { throw new Error(`нет скина ${id}`); })());
writeFileSync(`${TMP}/lab.json`, JSON.stringify({ skins: skins.map((s) => pack(s, true)), att: pack(m.ATTACHMENT_SKIN, false), wear: Number(arg('wear', '0')) }));
if (process.argv.includes('--prepare')) process.exit(0);
const r = spawnSync(process.execPath, ['scripts/blender.mjs', 'blender/skinlab.py', ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);
