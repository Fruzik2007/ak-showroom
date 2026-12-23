/** «Свой скин»: описание из формы и его запись в адресную строку. */
import { Color } from 'three';
import { CUSTOM_PATTERNS, type PatternId, type SkinDef } from '../config/skins';
import { T } from '../config/strings';

export interface CustomState { pattern: PatternId; colors: [string, string, string]; scale: number; gloss: number; seed: number }
export const DEFAULT_CUSTOM: CustomState = { pattern: 'WINTER', colors: ['#1f4a45', '#e07a3a', '#101a1c'], scale: 1, gloss: 0.1, seed: 12 };

const hex = /^[0-9a-f]{6}$/i;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function encodeCustom(c: CustomState) {
  return [c.pattern, ...c.colors.map((x) => x.slice(1)), Math.round(c.scale * 100), Math.round(c.gloss * 100), c.seed].join('_');
}

/** Чужая ссылка: принимаем только то, что входит в допустимые границы. */
export function decodeCustom(s: string): CustomState | null {
  const p = s.split('_');
  if (p.length !== 7 || !CUSTOM_PATTERNS.some((q) => q.id === p[0]) || !p.slice(1, 4).every((x) => hex.test(x))) return null;
  const [scale, gloss, seed] = p.slice(4).map(Number);
  if (![scale, gloss, seed].every(Number.isFinite)) return null;
  return { pattern: p[0] as PatternId, colors: [`#${p[1]}`, `#${p[2]}`, `#${p[3]}`], scale: clamp(scale / 100, 0.5, 2), gloss: clamp(gloss / 100, -0.6, 0.8), seed: clamp(Math.round(seed), 1, 999) };
}

export function randomCustom(): CustomState {
  const h = Math.random();
  const c = (dh: number, s: number, l: number) => `#${new Color().setHSL((h + dh + 1) % 1, s, l).getHexString()}`;
  const contrast = Math.random() < 0.5 ? 0.5 : 0.36;
  const dark = Math.random() < 0.6;
  return {
    pattern: CUSTOM_PATTERNS[Math.floor(Math.random() * CUSTOM_PATTERNS.length)].id,
    colors: [c(0, 0.25 + Math.random() * 0.4, dark ? 0.16 : 0.62), c(contrast, 0.6 + Math.random() * 0.35, 0.5), c(0.05, 0.25, dark ? 0.07 : 0.24)],
    scale: Math.round((0.6 + Math.random() * 1.1) * 100) / 100, gloss: Math.round((Math.random() * 1.2 - 0.5) * 100) / 100, seed: 1 + Math.floor(Math.random() * 998),
  };
}

export function customDef(s: CustomState): SkinDef {
  const [a, b, c] = s.colors;
  const d = `#${new Color(c).lerp(new Color(b), 0.35).getHexString()}`;
  const metal = s.pattern === 'DAMASCUS' || s.pattern === 'SCRAP' ? 1 : 0;
  const glow = s.pattern === 'CIRCUIT' ? 2.2 : s.pattern === 'GLITCH' ? 0.5 : 0;
  const base = { c: a, r: metal ? 0.32 : 0.46, m: metal, coat: 1, p: 1 };
  const dark = `#${new Color(c).multiplyScalar(0.5).getHexString()}`;
  // акцент интерфейса: самый насыщенный из трёх цветов, подтянутый до читаемой яркости
  const hsl = { h: 0, s: 0, l: 0 };
  const best = s.colors.map((x) => { new Color(x).getHSL(hsl); return { h: hsl.h, s: hsl.s, k: hsl.s * (1 - Math.abs(hsl.l - 0.5)) }; }).sort((x, y) => y.k - x.k)[0];
  const accent = `#${new Color().setHSL(best.h, Math.min(0.85, best.s), 0.66).getHexString()}`;
  return {
    id: 'custom', name: T.custom.title, note: T.custom.note, rarity: 'legendary', group: 'custom', pattern: s.pattern, colors: [a, b, c, d], scale: s.scale, gloss: s.gloss, seed: s.seed,
    zones: { paint: base, mag: base, wood: base, poly: { c: dark, r: 0.6, m: 0 }, barrel: { c, r: 0.34, m: 0.8, p: metal ? 1 : 0.4 }, weld: { ...base, r: 0.5 } },
    wear: { wood: 'plastic' }, clearcoat: { amount: Math.max(0, 0.45 + s.gloss * 0.7), rough: 0.14 }, emissive: glow || undefined, accent,
  };
}
