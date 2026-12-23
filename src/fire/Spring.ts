/** Затухающая пружина с фиксированным внутренним шагом: результат не зависит от частоты кадров. */
export class Spring {
  x = 0;
  v = 0;
  constructor(private k: number, private d: number) {}
  kick(v: number) { this.v += v; }
  update(dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.004));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-this.k * this.x - this.d * this.v) * h;
      this.x += this.v * h;
    }
    if (Math.abs(this.x) < 1e-6 && Math.abs(this.v) < 1e-5) this.x = this.v = 0;
    return this.x;
  }
  get active() { return this.x !== 0 || this.v !== 0; }
  reset() { this.x = this.v = 0; }
}
