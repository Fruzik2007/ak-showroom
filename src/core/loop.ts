/** Кадровый цикл. Логика идёт каждый кадр (это микросекунды), а рисуем только когда что-то изменилось. */
export class Loop {
  private last = 0;
  private dirty = 2;
  private streak = 0;
  fps = 0;
  frameMs = 0;
  rendered = 0;
  /** ?debug=1: рисовать непрерывно, иначе счётчик показывал бы паузы. */
  always = false;

  constructor(private update: (dt: number) => boolean, private render: (dt: number) => void, private sample: (ms: number) => void) {}

  invalidate(frames = 2) { this.dirty = Math.max(this.dirty, frames); }

  start() {
    this.last = performance.now();
    requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    requestAnimationFrame(this.tick);
    const ms = Math.max(0, now - this.last); // метка кадра бывает раньше performance.now(), если загрузка заняла поток
    this.last = now;
    if (this.update(ms / 1000)) this.dirty = Math.max(this.dirty, 2);
    if (!this.always && this.dirty <= 0) { this.streak = 0; return; }
    this.dirty--;
    if (++this.streak > 2) {
      this.sample(ms);
      this.frameMs += (ms - this.frameMs) * 0.08;
      this.fps = 1000 / Math.max(1, this.frameMs);
    } else if (this.streak === 1) this.frameMs = 16.7;
    this.rendered++;
    this.render(ms / 1000);
  };
}
