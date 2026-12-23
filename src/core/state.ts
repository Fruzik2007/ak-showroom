/**
 * Единственный автомат режимов. Режим задаёт только цели (степень разборки, X-Ray, мир, интерфейс),
 * а текущие значения к ним плавно подтягиваются. Поэтому любой переход можно прервать, а возврат в студию всегда полный.
 */
export type Mode = 'studio' | 'exploded' | 'xray' | 'fire' | 'fpv';
export const MODES: Mode[] = ['studio', 'exploded', 'xray', 'fire', 'fpv'];

export interface ModeTargets { explode: number; xray: number; world: 'studio' | 'range'; ui: boolean; armed: boolean; idle: boolean }

const BASE: ModeTargets = { explode: 0, xray: 0, world: 'studio', ui: true, armed: false, idle: true };
const TABLE: Record<Mode, ModeTargets> = {
  studio: BASE,
  exploded: { ...BASE, explode: 1 },
  xray: { ...BASE, xray: 1 },
  fire: { ...BASE, ui: false, armed: true, idle: false },
  fpv: { ...BASE, ui: false, armed: true, idle: false, world: 'range' },
};

export class ModeMachine {
  mode: Mode = 'studio';
  private subs: ((next: Mode, prev: Mode) => void)[] = [];
  /** Страж: вернёт false, если войти нельзя (например, не подтверждено предупреждение о звуке). */
  guard: (next: Mode) => boolean = () => true;

  get targets(): ModeTargets { return TABLE[this.mode]; }

  go(next: Mode): boolean {
    if (next === this.mode) return true;
    if (!this.guard(next)) return false;
    const prev = this.mode;
    this.mode = next;
    for (const f of this.subs) f(next, prev);
    return true;
  }

  on(f: (next: Mode, prev: Mode) => void) { this.subs.push(f); }
}

/** Равномерное движение к цели: одинаковая длительность в обе стороны и мгновенный разворот на полпути. */
export const approach = (v: number, target: number, step: number) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));
