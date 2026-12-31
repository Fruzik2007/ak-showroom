/** Плашки для ленты скинов: чистый CSS из цветов скина, без картинок и рендера. */
import type { PatternId, SkinDef } from '../config/skins';

type C = [string, string, string, string];
const gloss = 'linear-gradient(172deg, rgba(255,255,255,.34) 0%, rgba(255,255,255,.06) 24%, transparent 42%, rgba(0,0,0,.34) 100%)';
const metal = (a: string, b: string, hi: string) => `linear-gradient(115deg, ${a} 0%, ${b} 26%, ${hi} 41%, ${b} 54%, ${a} 78%, ${b} 100%)`;

const MAKE: Record<PatternId, (c: C) => string[]> = {
  CLASSIC: () => ['linear-gradient(100deg, transparent 61%, rgba(0,0,0,.65) 62%, transparent 64%)', 'linear-gradient(100deg, transparent 62%, #6b4a33 63%, #4a3121 74%, #7d5a3f 85%, #3d281b 100%)', 'radial-gradient(ellipse at 20% 78%, #9a5426 0 9%, transparent 26%)', 'radial-gradient(ellipse at 44% 24%, #83431d 0 7%, transparent 20%)', metal('#232120', '#4a4643', '#a19b92')],
  RUST: () => ['radial-gradient(circle at 24% 30%, #c4601f 0 12%, transparent 34%)', 'radial-gradient(circle at 74% 66%, #8c3710 0 18%, transparent 42%)', 'radial-gradient(circle at 56% 18%, #4d5a4c 0 14%, transparent 30%)', 'linear-gradient(140deg, #6e2c10, #a34a17 55%, #3a1a0d)'],
  SIGN: () => ['linear-gradient(180deg, transparent 62%, #f3f1e8 62%)', 'repeating-linear-gradient(118deg, #17181c 0 9px, #efb71c 9px 22px)'],
  SCRAP: (c) => [`linear-gradient(62deg, transparent 48%, #c9bfae 49% 51%, transparent 52%)`, `linear-gradient(128deg, ${c[0]} 34%, #c9bfae 35% 37%, ${c[1]} 38% 66%, #c9bfae 67% 69%, ${c[2]} 70%)`],
  CARBON: (c) => ['conic-gradient(from 40deg at 30% 40%, #2e3237, #0b0c0d 20%, #4c5157 32%, #15171a 48%, #3a3f45 64%, #0b0c0d 80%, #2e3237)', c[0]],
  MATTE: () => ['linear-gradient(160deg, #2b2d30, #17181a 70%)'],
  SAND: () => ['linear-gradient(160deg, #d9c096, #b99a6a 60%, #94784f)'],
  CIRCUIT: (c) => [`linear-gradient(90deg, transparent 18%, ${c[1]} 18% 21%, transparent 21% 62%, ${c[2]} 62% 65%, transparent 65%)`, `linear-gradient(0deg, transparent 30%, ${c[1]} 30% 34%, transparent 34% 68%, ${c[2]} 68% 72%, transparent 72%)`, c[0]],
  GRAFFITI: () => ['radial-gradient(circle at 20% 70%, #14cfc0 0 16%, transparent 36%)', 'radial-gradient(circle at 78% 28%, #ffcf2e 0 14%, transparent 34%)', 'radial-gradient(circle at 60% 78%, #6a3df0 0 14%, transparent 36%)', 'linear-gradient(120deg, #ff2f77, #f0e9df 62%)'],
  GLITCH: (c) => [`linear-gradient(0deg, transparent 20%, ${c[2]} 20% 28%, transparent 28% 56%, ${c[3]} 56% 62%, transparent 62%)`, `linear-gradient(90deg, ${c[1]} 0 34%, ${c[0]} 34% 52%, ${c[1]} 52% 70%, ${c[0]} 70%)`],
  GOLD: () => ['radial-gradient(ellipse at 34% 44%, transparent 22%, rgba(80,40,0,.55) 24% 27%, transparent 30%)', 'radial-gradient(ellipse at 70% 60%, transparent 18%, rgba(80,40,0,.5) 20% 23%, transparent 26%)', metal('#7a4d10', '#c98d25', '#ffe9a6')],
  CHROME: () => [metal('#050506', '#1c1e22', '#c6ccd6')],
  CHAMELEON: () => ['linear-gradient(118deg, #0f6e63 0%, #2c58c4 32%, #7b2fb0 58%, #c2456f 78%, #d08a35 100%)'],
  PEARL: () => ['linear-gradient(118deg, #f5ecdf 0%, #f3cdd8 26%, #cfe3ef 50%, #e6dcf3 72%, #f7efdc 100%)'],
  FOREST: (c) => blobs(c), WINTER: (c) => [`linear-gradient(38deg, transparent 40%, ${c[1]} 40% 62%, transparent 62%)`, `linear-gradient(118deg, transparent 58%, ${c[2]} 58% 74%, transparent 74%)`, `linear-gradient(160deg, ${c[0]}, ${c[3]})`],
  DESERT: (c) => [`linear-gradient(172deg, transparent 22%, ${c[1]} 26% 40%, transparent 44% 62%, ${c[3]} 66% 74%, transparent 78%)`, `linear-gradient(170deg, ${c[2]}, ${c[0]})`],
  DIGITAL: (c) => [`conic-gradient(${c[1]} 25%, transparent 0 50%, ${c[2]} 0 75%, transparent 0) 0 0/16px 16px`, `conic-gradient(${c[3]} 25%, transparent 0) 6px 10px/24px 20px`, c[0]],
  TEMPER: () => ['linear-gradient(98deg, #b9b6ae 0%, #d9a742 24%, #a8452f 42%, #6b2f86 60%, #2a55b8 80%, #6fa7c9 100%)'],
  DAMASCUS: (c) => [`repeating-radial-gradient(ellipse at 30% 130%, ${c[0]} 0 3px, ${c[1]} 4px 6px, ${c[2]} 7px 9px)`],
};
function blobs(c: C) {
  return [`radial-gradient(ellipse at 22% 30%, ${c[1]} 0 22%, transparent 23%)`, `radial-gradient(ellipse at 76% 72%, ${c[2]} 0 26%, transparent 27%)`, `radial-gradient(ellipse at 66% 18%, ${c[3]} 0 14%, transparent 15%)`, `radial-gradient(ellipse at 34% 92%, ${c[3]} 0 18%, transparent 19%)`, c[0]];
}

export function swatch(d: SkinDef): string {
  const flat = d.pattern === 'MATTE' || d.pattern === 'SAND';
  const layers = MAKE[d.pattern](d.colors).map((l) => (l.startsWith('#') ? `linear-gradient(${l}, ${l})` : l));
  return [...(flat ? [] : [gloss]), ...layers].join(', ');
}
/** Свой скин с классическими узорами берёт цвета пользователя, у остальных рисунок уже от них зависит. */
