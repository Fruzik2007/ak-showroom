/** Механика огня: темп на накопителе времени, магазин, перезарядка. Ничего не рисует и не звучит, только сообщает о событиях. */
import { FIRE_CFG } from '../config/fire';
import { MAG_SIZE, SHOT_INTERVAL } from '../config/stats';

export interface FireEvents {
  /** index: номер в очереди, age: сколько секунд назад по логике случился выстрел (меньше кадра). */
  shot(index: number, age: number): void;
  dry(): void;
  phase(p: 'magOut' | 'magIn' | 'bolt' | 'ready'): void;
  burstEnd(shots: number): void;
}

const R = FIRE_CFG.reload;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class FireControl {
  ammo = MAG_SIZE;
  held = false;
  armed = false;
  burst = 0;
  /** Всего выстрелов: для проверок темпа. */
  total = 0;
  private cool = 0;
  private sinceShot = 9;
  private reloadT = -1;
  private phase = 0;
  private dryDone = false;
  private pull = 0;

  constructor(private ev: FireEvents) {}

  get reloading() { return this.reloadT >= 0; }
  get reloadProgress() { return this.reloading ? this.reloadT / R.end : 0; }

  press() {
    if (!this.armed || this.held) return;
    this.held = true;
    this.dryDone = false;
  }

  release() {
    if (!this.held) return;
    this.held = false;
    this.endBurst();
  }

  reload() {
    if (!this.armed || this.reloading || this.ammo === MAG_SIZE) return;
    this.endBurst();
    this.reloadT = 0;
    this.phase = 0;
  }

  /** Полный сброс при выходе из режима: винтовка снова собрана и заряжена. */
  reset() {
    this.held = false;
    this.endBurst();
    this.reloadT = -1;
    this.cool = 0;
    this.ammo = MAG_SIZE;
  }

  private endBurst() {
    if (this.burst > 0) { const n = this.burst; this.burst = 0; this.ev.burstEnd(n); }
  }

  update(raw: number): boolean {
    const dt = Math.min(raw, FIRE_CFG.maxStep);
    this.sinceShot += dt;
    this.pull += ((this.held && this.armed ? 1 : 0) - this.pull) * (1 - Math.exp(-dt * 45));
    if (this.pull < 0.002) this.pull = 0;
    if (this.reloading) {
      this.reloadT += dt;
      const marks = [R.out, R.inEnd - 0.05, R.bolt, R.end];
      const names = ['magOut', 'magIn', 'bolt', 'ready'] as const;
      while (this.phase < 4 && this.reloadT >= marks[this.phase]) {
        const p = names[this.phase++];
        if (p === 'magIn') this.ammo = MAG_SIZE;
        this.ev.phase(p);
        if (p === 'ready') { this.reloadT = -1; this.cool = 0; this.dryDone = false; break; }
      }
    }
    this.cool -= dt;
    if (this.held && this.armed && !this.reloading) {
      // долг накопителя переносится на следующий выстрел: средний темп точный при любом FPS
      while (this.cool <= 0) {
        if (this.ammo <= 0) {
          if (!this.dryDone) { this.dryDone = true; this.ev.dry(); this.endBurst(); }
          this.cool = 0;
          break;
        }
        const age = Math.min(-this.cool, dt);
        this.ammo--;
        this.total++;
        this.sinceShot = age;
        this.ev.shot(this.burst++, age);
        this.cool += SHOT_INTERVAL;
      }
    } else if (this.cool < 0) this.cool = 0;
    return this.active;
  }

  get active() { return this.held || this.reloading || this.sinceShot < 0.2 || this.pull > 0; }

  /** Положение затвора 0..1: резкий откат, более медленный возврат. После последнего патрона он тоже закрывается. */
  get bolt() {
    const t = this.sinceShot;
    if (this.reloading) { const q = this.reloadT - R.bolt; return q > 0 ? smooth(0, 0.11, q) * (1 - smooth(0.17, 0.25, q)) : 0; }
    if (t < FIRE_CFG.boltOpen) return t / FIRE_CFG.boltOpen;
    return Math.max(0, 1 - smooth(FIRE_CFG.boltOpen, FIRE_CFG.boltClose, t));
  }

  get trigger() { return this.pull; }
  /** Магазин: 0 на месте, 1 вынут. */
  get mag() { return this.reloading ? smooth(R.out, R.outEnd, this.reloadT) * (1 - smooth(R.in, R.inEnd, this.reloadT)) : 0; }
  /** Наклон винтовки во время перезарядки. */
  get tilt() { return this.reloading ? smooth(0, 0.28, this.reloadT) * (1 - smooth(R.end - 0.34, R.end, this.reloadT)) : 0; }
}
