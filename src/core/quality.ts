/** Уровни качества. Автовыбор смотрит на реальное время кадра и только понижает уровень. */
export type QualityLevel = 'low' | 'medium' | 'high';
export interface QualityPreset { dpr: number; maxPixels: number; msaa: number; ao: boolean; aoScale: number; reflection: number; reflectionLevels: number; shadow: number; textures: number; bloom: boolean }

export const QUALITY: Record<QualityLevel, QualityPreset> = {
  high: { dpr: 2, maxPixels: 4.6e6, msaa: 4, ao: true, aoScale: 0.5, reflection: 0.5, reflectionLevels: 5, shadow: 2048, textures: 2048, bloom: true },
  medium: { dpr: 1.25, maxPixels: 2.4e6, msaa: 4, ao: true, aoScale: 0.5, reflection: 0.33, reflectionLevels: 4, shadow: 1024, textures: 2048, bloom: true },
  low: { dpr: 1.6, maxPixels: 1.0e6, msaa: 0, ao: false, aoScale: 0.5, reflection: 0.25, reflectionLevels: 3, shadow: 1024, textures: 1024, bloom: false },
};
const ORDER: QualityLevel[] = ['high', 'medium', 'low'];
const KEY = 'kustar.quality';

export class QualityManager {
  level: QualityLevel;
  auto = true;
  onChange: (l: QualityLevel) => void = () => undefined;
  private acc = 0;
  private n = 0;
  private skip = 30;

  constructor() {
    const forced = new URLSearchParams(location.search).get('q') ?? localStorage.getItem(KEY);
    if (forced && forced in QUALITY) {
      this.level = forced as QualityLevel;
      this.auto = false;
    } else {
      const mobile = matchMedia('(pointer: coarse)').matches;
      this.level = mobile ? 'low' : (navigator.hardwareConcurrency ?? 8) <= 4 ? 'medium' : 'high';
    }
  }

  get preset() { return QUALITY[this.level]; }

  set(l: QualityLevel | 'auto') {
    if (l === 'auto') {
      this.auto = true;
      localStorage.removeItem(KEY);
      return;
    }
    this.auto = false;
    localStorage.setItem(KEY, l);
    this.apply(l);
  }

  private apply(l: QualityLevel) {
    if (l === this.level) return;
    this.level = l;
    this.skip = 60;
    this.acc = this.n = 0;
    this.onChange(l);
  }

  /** Вызывается только для кадров, идущих подряд: паузы рендера по требованию не считаются просадкой. */
  sample(ms: number) {
    if (!this.auto || ms > 250) return;
    if (this.skip > 0) { this.skip--; return; }
    this.acc += ms;
    if (++this.n < 75) return;
    const avg = this.acc / this.n;
    this.acc = this.n = 0;
    const i = ORDER.indexOf(this.level);
    if (avg > 21 && i < ORDER.length - 1) this.apply(ORDER[i + 1]);
  }

  /** После загрузки шейдеров, смены режима и т.п. первые кадры не показательны. */
  rest(frames = 45) { this.skip = Math.max(this.skip, frames); }
}
