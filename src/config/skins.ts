import type { WearKind, Zone } from './zones';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type SkinGroup = 'classic' | 'tactical' | 'neon' | 'luxury' | 'camo' | 'special' | 'custom';
export type PatternId =
  | 'CLASSIC' | 'RUST' | 'SIGN' | 'SCRAP' | 'CARBON' | 'MATTE' | 'SAND' | 'CIRCUIT' | 'GRAFFITI' | 'GLITCH' | 'GOLD' | 'CHROME'
  | 'CHAMELEON' | 'PEARL' | 'FOREST' | 'WINTER' | 'DESERT' | 'DIGITAL' | 'TEMPER' | 'DAMASCUS';

/** Вид зоны: цвет, шероховатость, металличность, лак 0..1, доля узора 0..1. */
export interface ZoneLook { c: string; r: number; m: number; coat?: number; p?: number }

export interface SkinDef {
  id: string;
  name: string;
  note: string;
  rarity: Rarity;
  group: SkinGroup;
  pattern: PatternId;
  /** Четыре цвета узора. */
  colors: [string, string, string, string];
  scale: number;
  /** Сдвиг блеска: -1 матовее, +1 глянцевее. */
  gloss: number;
  seed: number;
  zones: Partial<Record<Zone, ZoneLook>>;
  wear?: Partial<Record<Zone, WearKind>>;
  /** Что открывается под краской. */
  bare?: string;
  clearcoat?: { amount: number; rough: number };
  iridescence?: { amount: number; ior: number; min: number; max: number };
  emissive?: number;
  /** Холст с графикой: проецируется сбоку. */
  gfx?: 'sign' | 'graffiti' | 'ornament';
  accent: string;
}

/** Общая база: то, что скин не переопределил. */
export const BASE_ZONES: Record<Zone, ZoneLook> = {
  paint: { c: '#23262b', r: 0.4, m: 1, p: 1 },
  steel: { c: '#8e9196', r: 0.3, m: 1 },
  wood: { c: '#6b3618', r: 0.42, m: 0, coat: 0.8 },
  poly: { c: '#17181a', r: 0.56, m: 0 },
  rubber: { c: '#111112', r: 0.82, m: 0 },
  brass: { c: '#c98f3c', r: 0.24, m: 1 },
  barrel: { c: '#2b2e34', r: 0.33, m: 1 },
  mag: { c: '#24272a', r: 0.44, m: 1, p: 1 },
  weld: { c: '#6d6a68', r: 0.42, m: 1 },
  fast: { c: '#a2a5a9', r: 0.32, m: 1 },
  glass: { c: '#05080a', r: 0.05, m: 0 },
  emit: { c: '#ff3020', r: 0.4, m: 0 },
};

export const BASE_WEAR: Record<Zone, WearKind> = {
  paint: 'metal', steel: 'metal', wood: 'wood', poly: 'plastic', rubber: 'rubber', brass: 'brass', barrel: 'metal', mag: 'metal', weld: 'metal', fast: 'metal',
  glass: 'plastic', emit: 'plastic',
};

const painted = (c: string, r: number, m = 0): Partial<Record<Zone, ZoneLook>> => ({ paint: { c, r, m, p: 1 }, mag: { c, r, m, p: 1 } });

export const SKINS: SkinDef[] = [
  {
    id: 'classic', name: 'Старое железо', note: 'Масло, ржавчина в щелях и доска из забора', rarity: 'common', group: 'classic', pattern: 'CLASSIC',
    colors: ['#4d4a47', '#523f30', '#262422', '#a8a49d'], scale: 1, gloss: 0, seed: 3,
    zones: {
      paint: { c: '#4f4c48', r: 0.48, m: 0.88, p: 1 }, mag: { c: '#4a4845', r: 0.50, m: 0.88, p: 1 }, barrel: { c: '#57534e', r: 0.42, m: 0.95, p: 1 }, steel: { c: '#67625c', r: 0.45, m: 1, p: 1 },
      fast: { c: '#77706a', r: 0.44, m: 1, p: 1 }, weld: { c: '#625c55', r: 0.50, m: 1, p: 0.8 }, wood: { c: '#5c412e', r: 0.62, m: 0, p: 1 }, poly: { c: '#1d1b19', r: 0.70, m: 0 }, rubber: { c: '#1b1a19', r: 0.72, m: 0 }, brass: { c: '#a87a3c', r: 0.36, m: 1 },
    },
    bare: '#9c968c', clearcoat: { amount: 0.25, rough: 0.35 }, accent: '#d98b4a',
  },
  {
    id: 'rust', name: 'Ржавый выживший', note: 'Десять зим под открытым небом', rarity: 'common', group: 'classic', pattern: 'RUST',
    colors: ['#4d5148', '#3a1a0d', '#a34a17', '#6e2c10'], scale: 1, gloss: -0.2, seed: 11,
    zones: { paint: { c: '#4d5148', r: 0.6, m: 0.4, p: 1 }, mag: { c: '#454a45', r: 0.6, m: 0.4, p: 1 }, barrel: { c: '#40332c', r: 0.62, m: 0.7, p: 0.8 }, steel: { c: '#7a7069', r: 0.5, m: 1, p: 0.55 }, fast: { c: '#7a6a60', r: 0.55, m: 0.9, p: 0.5 }, weld: { c: '#57483f', r: 0.6, m: 0.8, p: 0.7 }, wood: { c: '#8a7d6c', r: 0.82, m: 0 }, poly: { c: '#3b3a36', r: 0.8, m: 0 } },
    accent: '#d8692c',
  },
  {
    id: 'sign', name: 'Дорожный знак', note: 'Собрана из того, что стояло на трассе', rarity: 'uncommon', group: 'classic', pattern: 'SIGN',
    colors: ['#f2b705', '#15161a', '#f4f2ea', '#c62a1f'], scale: 1, gloss: 0.1, seed: 5,
    zones: { ...painted('#f2b705', 0.36, 0), barrel: { c: '#5a5d61', r: 0.4, m: 1 }, wood: { c: '#a07844', r: 0.6, m: 0, coat: 0.2 }, poly: { c: '#1b1c1f', r: 0.6, m: 0 } },
    gfx: 'sign', accent: '#ffc61a',
  },
  {
    id: 'scrap', name: 'Сварной лом', note: 'Обрезки листа, стянутые швами', rarity: 'uncommon', group: 'classic', pattern: 'SCRAP',
    colors: ['#6f7276', '#8a5a34', '#40484f', '#a39c8f'], scale: 1, gloss: 0, seed: 21,
    zones: { paint: { c: '#6f7276', r: 0.42, m: 1, p: 1 }, mag: { c: '#5d6166', r: 0.45, m: 1, p: 1 }, barrel: { c: '#55585c', r: 0.4, m: 1 }, wood: { c: '#5b4a39', r: 0.7, m: 0 }, poly: { c: '#2b2a28', r: 0.7, m: 0 } },
    accent: '#9fb4c8',
  },
  {
    id: 'carbon', name: 'Кованый карбон', note: 'Рубленое волокно под глубоким лаком', rarity: 'epic', group: 'tactical', pattern: 'CARBON',
    colors: ['#08090a', '#4c5157', '#1a1c1f', '#7b828a'], scale: 1, gloss: 0.2, seed: 8,
    zones: { paint: { c: '#101113', r: 0.42, m: 0.35, coat: 1, p: 1 }, mag: { c: '#101113', r: 0.42, m: 0.35, coat: 1, p: 1 }, wood: { c: '#101113', r: 0.42, m: 0.35, coat: 1, p: 1 }, poly: { c: '#0e0f10', r: 0.6, m: 0 }, barrel: { c: '#1c1e21', r: 0.3, m: 1 }, steel: { c: '#4a4d52', r: 0.28, m: 1 }, fast: { c: '#c0392b', r: 0.3, m: 1 }, weld: { c: '#222427', r: 0.45, m: 1 } },
    wear: { wood: 'plastic' }, clearcoat: { amount: 1, rough: 0.05 }, accent: '#ff5a45',
  },
  {
    id: 'matte', name: 'Матовый чёрный', note: 'Ничего лишнего и ни одного блика', rarity: 'common', group: 'tactical', pattern: 'MATTE',
    colors: ['#1b1c1e', '#232427', '#131416', '#2d2f33'], scale: 1, gloss: -0.1, seed: 2,
    zones: { paint: { c: '#1b1c1e', r: 0.62, m: 0.1, p: 1 }, mag: { c: '#1b1c1e', r: 0.62, m: 0.1, p: 1 }, wood: { c: '#1d1e20', r: 0.7, m: 0, p: 1 }, poly: { c: '#151618', r: 0.74, m: 0 }, barrel: { c: '#1a1b1d', r: 0.5, m: 0.6 }, steel: { c: '#3a3c40', r: 0.42, m: 1 }, fast: { c: '#3d3f43', r: 0.42, m: 1 }, weld: { c: '#26272a', r: 0.6, m: 0.5 } },
    wear: { wood: 'plastic' }, accent: '#c9ced6',
  },
  {
    id: 'sand', name: 'Песчаный керамокот', note: 'Керамическое покрытие цвета сухой глины', rarity: 'uncommon', group: 'tactical', pattern: 'SAND',
    colors: ['#a98c66', '#8d7350', '#c2a67e', '#5e4d38'], scale: 1, gloss: 0, seed: 4,
    zones: { paint: { c: '#a98c66', r: 0.5, m: 0, p: 1 }, mag: { c: '#7e6849', r: 0.55, m: 0, p: 0.6 }, wood: { c: '#8d7350', r: 0.62, m: 0, p: 1 }, poly: { c: '#4f4434', r: 0.7, m: 0 }, barrel: { c: '#2c2a27', r: 0.45, m: 0.8 }, steel: { c: '#4c4a46', r: 0.38, m: 1 }, fast: { c: '#2f2d2a', r: 0.4, m: 1 }, weld: { c: '#a08560', r: 0.58, m: 0 } },
    wear: { wood: 'plastic' }, accent: '#e6bd80',
  },
  {
    id: 'circuit', name: 'Неоновые схемы', note: 'Дорожки под током', rarity: 'epic', group: 'neon', pattern: 'CIRCUIT',
    colors: ['#070b14', '#19f0ff', '#ff2bd6', '#0f1b30'], scale: 1, gloss: 0.1, seed: 7,
    zones: { paint: { c: '#070b14', r: 0.34, m: 0.3, coat: 0.6, p: 1 }, mag: { c: '#070b14', r: 0.34, m: 0.3, coat: 0.6, p: 1 }, wood: { c: '#0a0f1b', r: 0.4, m: 0.1, coat: 0.6, p: 1 }, poly: { c: '#0b0e14', r: 0.6, m: 0 }, barrel: { c: '#10151f', r: 0.26, m: 1 }, steel: { c: '#3f4c66', r: 0.25, m: 1 }, fast: { c: '#d5a44a', r: 0.25, m: 1 }, weld: { c: '#1b2333', r: 0.4, m: 1 } },
    wear: { wood: 'plastic' }, clearcoat: { amount: 1, rough: 0.08 }, emissive: 2.6, accent: '#19f0ff',
  },
  {
    id: 'graffiti', name: 'Граффити', note: 'Три баллона и одна тёмная ночь', rarity: 'rare', group: 'neon', pattern: 'GRAFFITI',
    colors: ['#d9d6cf', '#ff3d7f', '#1fd1c2', '#ffd23f'], scale: 1, gloss: 0, seed: 9,
    zones: { ...painted('#d9d6cf', 0.48, 0), wood: { c: '#cfccc4', r: 0.6, m: 0, p: 1 }, poly: { c: '#1a1a1d', r: 0.65, m: 0 }, barrel: { c: '#26282c', r: 0.38, m: 1 }, weld: { c: '#b8b5ae', r: 0.5, m: 0.2, p: 0.8 } },
    wear: { wood: 'plastic' }, gfx: 'graffiti', accent: '#ff5c93',
  },
  {
    id: 'glitch', name: 'Кислотный глитч', note: 'Сигнал потерян, картинка осталась', rarity: 'rare', group: 'neon', pattern: 'GLITCH',
    colors: ['#0c0d10', '#b6ff1a', '#ff2e88', '#2be4ff'], scale: 1, gloss: 0.1, seed: 13,
    zones: { ...painted('#0c0d10', 0.32, 0), wood: { c: '#0c0d10', r: 0.4, m: 0, p: 1 }, poly: { c: '#0f1012', r: 0.55, m: 0 }, barrel: { c: '#17181b', r: 0.3, m: 1 }, steel: { c: '#b6ff1a', r: 0.32, m: 0.9 }, fast: { c: '#20222a', r: 0.3, m: 1 }, weld: { c: '#17181b', r: 0.5, m: 0.4 } },
    wear: { wood: 'plastic' }, emissive: 0.55, accent: '#b6ff1a',
  },
  {
    id: 'gold', name: 'Гравированное золото', note: 'Растительный орнамент ручной резки', rarity: 'legendary', group: 'luxury', pattern: 'GOLD',
    colors: ['#f0b23e', '#5c3207', '#ffd98a', '#8a5310'], scale: 1, gloss: 0, seed: 6,
    zones: { paint: { c: '#f0b23e', r: 0.17, m: 1, p: 1 }, mag: { c: '#f0b23e', r: 0.17, m: 1, p: 1 }, wood: { c: '#2a0d08', r: 0.22, m: 0, coat: 1 }, poly: { c: '#1c0b08', r: 0.3, m: 0, coat: 0.8 }, barrel: { c: '#e2a433', r: 0.14, m: 1, p: 0.5 }, steel: { c: '#f3d9a0', r: 0.14, m: 1 }, fast: { c: '#fff0cf', r: 0.12, m: 1 }, weld: { c: '#d99a2c', r: 0.3, m: 1 }, rubber: { c: '#160b08', r: 0.7, m: 0 } },
    wear: { paint: 'noble', mag: 'noble', barrel: 'noble', steel: 'noble', fast: 'noble', weld: 'noble' }, clearcoat: { amount: 1, rough: 0.04 }, gfx: 'ornament', accent: '#ffc456',
  },
  {
    id: 'chrome', name: 'Чёрный хром', note: 'Зеркало, в котором отражается только студия', rarity: 'epic', group: 'luxury', pattern: 'CHROME',
    colors: ['#3a3d44', '#24262b', '#5a5e68', '#0c0d0f'], scale: 1, gloss: 0, seed: 1,
    zones: { paint: { c: '#3f424a', r: 0.05, m: 1, p: 1 }, mag: { c: '#3a3d44', r: 0.06, m: 1, p: 1 }, wood: { c: '#0a0a0c', r: 0.2, m: 0, coat: 1, p: 0 }, poly: { c: '#0b0b0d', r: 0.35, m: 0, coat: 0.6 }, barrel: { c: '#5a5e68', r: 0.05, m: 1 }, steel: { c: '#c8ccd4', r: 0.06, m: 1 }, fast: { c: '#e9ebef', r: 0.06, m: 1 }, weld: { c: '#4a4d55', r: 0.2, m: 1 } },
    wear: { paint: 'noble', mag: 'noble', barrel: 'noble', steel: 'noble', fast: 'noble', weld: 'noble' }, clearcoat: { amount: 1, rough: 0.03 }, accent: '#aeb9d0',
  },
  {
    id: 'chameleon', name: 'Хамелеон', note: 'Фиолетовый, бирюзовый, медный: зависит от угла', rarity: 'legendary', group: 'luxury', pattern: 'CHAMELEON',
    colors: ['#5b2f9e', '#0fa3a8', '#c4562a', '#1a0f33'], scale: 1, gloss: 0, seed: 17,
    zones: { paint: { c: '#6a4a9e', r: 0.24, m: 1, coat: 1, p: 1 }, mag: { c: '#6a4a9e', r: 0.24, m: 1, coat: 1, p: 1 }, wood: { c: '#4d3580', r: 0.28, m: 0.9, coat: 1, p: 1 }, poly: { c: '#0d0b12', r: 0.5, m: 0 }, barrel: { c: '#7a62b0', r: 0.2, m: 1, p: 0.8 }, steel: { c: '#c9c4d8', r: 0.18, m: 1 }, weld: { c: '#6a4a9e', r: 0.35, m: 1, p: 0.8 } },
    wear: { wood: 'plastic' }, clearcoat: { amount: 1, rough: 0.04 }, iridescence: { amount: 1, ior: 1.9, min: 260, max: 520 }, accent: '#a57bff',
  },
  {
    id: 'pearl', name: 'Перламутр', note: 'Раковина изнутри и полированная бронза', rarity: 'legendary', group: 'luxury', pattern: 'PEARL',
    colors: ['#efe9e2', '#f7d9df', '#cfe6ea', '#d9cfc2'], scale: 1, gloss: 0, seed: 15,
    zones: { paint: { c: '#efe9e2', r: 0.26, m: 0.05, coat: 1, p: 1 }, mag: { c: '#efe9e2', r: 0.26, m: 0.05, coat: 1, p: 1 }, wood: { c: '#efe9e2', r: 0.26, m: 0.05, coat: 1, p: 1 }, poly: { c: '#6e5a4a', r: 0.35, m: 0, coat: 0.7 }, barrel: { c: '#c98a5a', r: 0.16, m: 1 }, steel: { c: '#d99c6a', r: 0.15, m: 1 }, fast: { c: '#e6b080', r: 0.14, m: 1 }, weld: { c: '#c98a5a', r: 0.3, m: 1 }, rubber: { c: '#4a3d34', r: 0.7, m: 0 } },
    wear: { paint: 'plastic', mag: 'plastic', wood: 'plastic', barrel: 'noble', steel: 'noble', fast: 'noble', weld: 'noble' }, clearcoat: { amount: 1, rough: 0.05 }, iridescence: { amount: 0.95, ior: 1.7, min: 320, max: 620 }, accent: '#f2c6d0',
  },
  {
    id: 'forest', name: 'Лес', note: 'Четыре краски и мох', rarity: 'common', group: 'camo', pattern: 'FOREST',
    colors: ['#4b5530', '#2b331f', '#6b5a3a', '#14160f'], scale: 1, gloss: -0.1, seed: 19,
    zones: { paint: { c: '#4b5530', r: 0.66, m: 0, p: 1 }, mag: { c: '#4b5530', r: 0.66, m: 0, p: 1 }, wood: { c: '#4b5530', r: 0.7, m: 0, p: 1 }, poly: { c: '#25281c', r: 0.75, m: 0 }, barrel: { c: '#22251c', r: 0.55, m: 0.5, p: 0.7 }, weld: { c: '#4b5530', r: 0.7, m: 0, p: 1 }, rubber: { c: '#1f2118', r: 0.85, m: 0 } },
    wear: { wood: 'plastic' }, accent: '#a4bd62',
  },
  {
    id: 'winter', name: 'Зима', note: 'Ломаные осколки поверх известковой побелки', rarity: 'uncommon', group: 'camo', pattern: 'WINTER',
    colors: ['#e4e8ea', '#a9b4bc', '#6b7780', '#c9d3d9'], scale: 1, gloss: -0.1, seed: 23,
    zones: { paint: { c: '#e4e8ea', r: 0.6, m: 0, p: 1 }, mag: { c: '#e4e8ea', r: 0.6, m: 0, p: 1 }, wood: { c: '#dfe4e6', r: 0.66, m: 0, p: 1 }, poly: { c: '#59636b', r: 0.7, m: 0 }, barrel: { c: '#808b93', r: 0.5, m: 0.4, p: 0.8 }, weld: { c: '#cfd6da', r: 0.62, m: 0, p: 1 }, rubber: { c: '#8d979d', r: 0.85, m: 0 } },
    wear: { wood: 'plastic' }, accent: '#a8d8f0',
  },
  {
    id: 'desert', name: 'Пустыня', note: 'Полосы, нанесённые широкой кистью', rarity: 'uncommon', group: 'camo', pattern: 'DESERT',
    colors: ['#c9a973', '#8c5f36', '#e2cda0', '#4d3a28'], scale: 1, gloss: -0.1, seed: 29,
    zones: { paint: { c: '#c9a973', r: 0.68, m: 0, p: 1 }, mag: { c: '#c9a973', r: 0.68, m: 0, p: 1 }, wood: { c: '#c9a973', r: 0.72, m: 0, p: 1 }, poly: { c: '#54452f', r: 0.75, m: 0 }, barrel: { c: '#6d5b40', r: 0.55, m: 0.3, p: 0.8 }, weld: { c: '#bd9d69', r: 0.7, m: 0, p: 1 }, rubber: { c: '#4a4032', r: 0.85, m: 0 } },
    wear: { wood: 'plastic' }, accent: '#f0c070',
  },
  {
    id: 'digital', name: 'Цифровой', note: 'Пиксели городской ночи', rarity: 'rare', group: 'camo', pattern: 'DIGITAL',
    colors: ['#4a5868', '#232b36', '#8796a5', '#0f1318'], scale: 1, gloss: 0, seed: 31,
    zones: { paint: { c: '#4a5868', r: 0.55, m: 0, p: 1 }, mag: { c: '#4a5868', r: 0.55, m: 0, p: 1 }, wood: { c: '#4a5868', r: 0.6, m: 0, p: 1 }, poly: { c: '#161a20', r: 0.7, m: 0 }, barrel: { c: '#20262e', r: 0.45, m: 0.7 }, weld: { c: '#3a4552', r: 0.6, m: 0, p: 1 } },
    wear: { wood: 'plastic' }, accent: '#7fb0e6',
  },
  {
    id: 'temper', name: 'Цвета побежалости', note: 'Закалённая сталь: солома, пурпур, синева', rarity: 'epic', group: 'special', pattern: 'TEMPER',
    colors: ['#b9b6ae', '#c98a2e', '#7a2f7d', '#2a55b8'], scale: 1, gloss: 0, seed: 37,
    zones: { paint: { c: '#b9b6ae', r: 0.2, m: 1, p: 1 }, mag: { c: '#b9b6ae', r: 0.22, m: 1, p: 1 }, barrel: { c: '#b0ada6', r: 0.18, m: 1, p: 1 }, steel: { c: '#b9b6ae', r: 0.2, m: 1, p: 0.8 }, fast: { c: '#5d6fa8', r: 0.18, m: 1 }, weld: { c: '#6d5f9a', r: 0.34, m: 1, p: 0.6 }, wood: { c: '#2b2017', r: 0.36, m: 0, coat: 0.9 }, poly: { c: '#141416', r: 0.5, m: 0 } },
    clearcoat: { amount: 0.8, rough: 0.12 }, accent: '#7f8dff',
  },
  {
    id: 'damascus', name: 'Дамасская сталь', note: 'Четыреста слоёв, протравленных кислотой', rarity: 'legendary', group: 'special', pattern: 'DAMASCUS',
    colors: ['#2c2e33', '#c3c6ca', '#7d8187', '#121316'], scale: 1, gloss: 0, seed: 41,
    zones: { paint: { c: '#7d8187', r: 0.3, m: 1, p: 1 }, mag: { c: '#7d8187', r: 0.3, m: 1, p: 1 }, barrel: { c: '#7d8187', r: 0.28, m: 1, p: 1 }, steel: { c: '#a4a7ac', r: 0.26, m: 1, p: 0.7 }, fast: { c: '#c79a55', r: 0.22, m: 1 }, weld: { c: '#6a6d72', r: 0.36, m: 1, p: 0.5 }, wood: { c: '#3a1a10', r: 0.3, m: 0, coat: 1 }, poly: { c: '#1b0f0b', r: 0.4, m: 0, coat: 0.6 } },
    clearcoat: { amount: 1, rough: 0.07 }, accent: '#d8dde4',
  },
];

export const DEFAULT_SKIN = 'classic';

/** Узоры, доступные в генераторе «Свой скин». */
export const CUSTOM_PATTERNS: { id: PatternId; label: string }[] = [
  { id: 'FOREST', label: 'Пятна' }, { id: 'WINTER', label: 'Осколки' }, { id: 'DESERT', label: 'Полосы' }, { id: 'DIGITAL', label: 'Пиксели' },
  { id: 'CIRCUIT', label: 'Схемы' }, { id: 'GLITCH', label: 'Глитч' }, { id: 'CARBON', label: 'Карбон' }, { id: 'DAMASCUS', label: 'Дамаск' },
  { id: 'SCRAP', label: 'Заплаты' }, { id: 'PEARL', label: 'Разводы' },
];

/** Обвесы красятся в свой нейтральный материал и от скина не зависят. */
export const ATTACHMENT_SKIN: SkinDef = {
  id: 'attachments', name: '', note: '', rarity: 'common', group: 'tactical', pattern: 'CLASSIC', colors: ['#4d4a47', '#523f30', '#262422', '#a8a49d'], scale: 1, gloss: 0, seed: 12,
  // mag в атласе обвесов: синяя изолента голографа, emit: красный провод
  zones: { paint: { c: '#4a4744', r: 0.48, m: 0.88, p: 1 }, poly: { c: '#1b1a19', r: 0.66, m: 0 }, steel: { c: '#67625c', r: 0.45, m: 1, p: 1 }, fast: { c: '#77706a', r: 0.44, m: 1, p: 1 }, weld: { c: '#625c55', r: 0.5, m: 1, p: 0.8 },
    rubber: { c: '#1b1a19', r: 0.78, m: 0 }, mag: { c: '#1f3f66', r: 0.62, m: 0 }, emit: { c: '#8f1c12', r: 0.45, m: 0 } },
  wear: { mag: 'rubber' }, bare: '#9c968c', clearcoat: { amount: 0.25, rough: 0.35 }, accent: '#ffffff',
};
