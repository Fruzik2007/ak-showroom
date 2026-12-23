import { ATTACHMENTS, STOCKS, type Slot, type StockId } from './attachments';

/** Игровые значения, к реальному оружию отношения не имеют. */
export const BASE_STATS = { damage: 50, rpm: 450, velocity: 375, control: 58, noise: 86, handling: 62 };
export type Stats = typeof BASE_STATS;
export type StatKey = keyof Stats;
export const STAT_MAX: Stats = { damage: 100, rpm: 900, velocity: 700, control: 100, noise: 100, handling: 100 };

export const MAG_SIZE = 30;
export const SHOT_INTERVAL = 60 / BASE_STATS.rpm; // 0,1333 с

export function computeStats(att: Partial<Record<Slot, string | null>>, stock: StockId): Stats {
  const s = { ...BASE_STATS };
  const add = (m: Partial<Record<StatKey, number>>) => { for (const k in m) s[k as StatKey] += m[k as StatKey] ?? 0; };
  for (const id of Object.values(att)) { const d = ATTACHMENTS.find((a) => a.id === id); if (d) add(d.mods); }
  add(STOCKS.find((q) => q.id === stock)!.mods);
  return s;
}
