/** Звуковой движок: шина → компрессор → ограничитель → громкость. Контекст создаётся после первого действия пользователя. */
import { SHOT_INTERVAL } from '../config/stats';
import { FOLEY, impulse, ring, shot, type Foley, type ShotKind } from './synth';

const KEY = 'kustar.muted';
const VARIANTS = 6;
/** Громкость готовых вариантов: пик буфера после нормировки. */
const LEVEL: Record<ShotKind, number> = { plain: 0.86, brake: 0.95, supp: 0.34, home: 0.46 };
type World = 'studio' | 'range';

interface Chain { bus: GainNode; send: GainNode; rooms: Record<World, GainNode>; volume: GainNode }

function buildChain(ctx: BaseAudioContext): Chain {
  const bus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -15; comp.knee.value = 8; comp.ratio.value = 3.5; comp.attack.value = 0.003; comp.release.value = 0.14;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.06;
  // мягкое насыщение не выпускает пик за ±0,92, даже если компрессор не успел за щелчком
  const clip = ctx.createWaveShaper();
  const c = new Float32Array(2049);
  for (let i = 0; i < c.length; i++) { const x = i / 1024 - 1; c[i] = 0.92 * Math.tanh(x * 1.25) / Math.tanh(1.25); }
  clip.curve = c;
  const pre = ctx.createGain();
  pre.gain.value = 0.62;
  const volume = ctx.createGain();
  bus.connect(comp).connect(lim).connect(pre).connect(clip).connect(volume).connect(ctx.destination);
  const send = ctx.createGain();
  const rooms = {} as Record<World, GainNode>;
  for (const w of ['studio', 'range'] as const) {
    const conv = ctx.createConvolver();
    conv.normalize = false;
    conv.buffer = impulse(ctx, w);
    const g = ctx.createGain();
    g.gain.value = 0;
    send.connect(conv).connect(g).connect(bus);
    rooms[w] = g;
  }
  return { bus, send, rooms, volume };
}
const WET: Record<World, number> = { studio: 0.10, range: 0.26 };

export class AudioEngine {
  muted = localStorage.getItem(KEY) === '1';
  private ctx: AudioContext | null = null;
  private ch: Chain | null = null;
  private bank: Partial<Record<ShotKind, AudioBuffer[]>> = {};
  private pending = new Set<ShotKind>();
  private world: World = 'studio';
  private lastShot = -1;
  private lastVar = -1;
  private rings = 0;

  get running() { return this.ctx?.state === 'running'; }

  /** Вызывается из обработчика жеста. */
  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ch = buildChain(this.ctx);
      this.ch.volume.gain.value = 0.9;
      this.setWorld(this.world);
      void this.prepare('plain');
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    localStorage.setItem(KEY, m ? '1' : '0');
    if (m) {
      if (this.ctx && this.ch) {
        this.ch.volume.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012);
        setTimeout(() => { if (this.muted) void this.ctx?.suspend(); }, 120);
      }
    } else {
      this.unlock();
      if (this.ctx && this.ch) this.ch.volume.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.02);
    }
  }

  setWorld(w: World) {
    this.world = w;
    if (!this.ctx || !this.ch) return;
    for (const k of ['studio', 'range'] as const) this.ch.rooms[k].gain.setTargetAtTime(k === w ? WET[k] : 0, this.ctx.currentTime, 0.08);
  }

  /** Заранее считает несколько вариантов выстрела, чтобы во время очереди не строить большой граф. */
  async prepare(kind: ShotKind) {
    if (!this.ctx || this.bank[kind] || this.pending.has(kind)) return;
    this.pending.add(kind);
    const out: AudioBuffer[] = [];
    for (let i = 0; i < VARIANTS; i++) {
      const off = new OfflineAudioContext(1, Math.floor(this.ctx.sampleRate * 0.62), this.ctx.sampleRate);
      shot(off, off.destination, 0.001, kind);
      const b = await off.startRendering();
      const d = b.getChannelData(0);
      let peak = 0;
      for (const v of d) peak = Math.max(peak, Math.abs(v));
      const k = LEVEL[kind] / peak;
      const fade = Math.floor(d.length * 0.08);
      for (let j = 0; j < d.length; j++) d[j] *= k * Math.min(1, (d.length - j) / fade);
      out.push(b);
    }
    this.bank[kind] = out;
    this.pending.delete(kind);
  }

  /** Выстрелы очереди стоят на сетке currentTime ровно через 133,3 мс, кадры на ритм не влияют. */
  shot(kind: ShotKind, index: number) {
    const { ctx, ch } = this;
    if (!ctx || !ch || this.muted || ctx.state !== 'running') return 0;
    const soon = ctx.currentTime + 0.014;
    let t = soon;
    if (index > 0) {
      const grid = this.lastShot + SHOT_INTERVAL;
      if (Math.abs(grid - soon) < 0.05 && grid > ctx.currentTime) t = grid;
    }
    this.lastShot = t;
    const bank = this.bank[kind];
    const g = ctx.createGain();
    g.gain.value = 0.9 + Math.random() * 0.2;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 9500 + Math.random() * 7000;
    f.connect(g);
    g.connect(ch.bus);
    g.connect(ch.send);
    if (bank) {
      let v = Math.floor(Math.random() * bank.length);
      if (v === this.lastVar) v = (v + 1) % bank.length;
      this.lastVar = v;
      const s = ctx.createBufferSource();
      s.buffer = bank[v];
      s.playbackRate.value = 0.965 + Math.random() * 0.07;
      s.connect(f);
      s.start(t);
    } else {
      f.frequency.value = 16000;
      g.gain.value *= 0.45;
      shot(ctx, f, t, kind);
      void this.prepare(kind);
    }
    return t;
  }

  foley(name: Foley, delay = 0, gain = 1) {
    const { ctx, ch } = this;
    if (!ctx || !ch || this.muted || ctx.state !== 'running') return;
    const g = ctx.createGain();
    g.gain.value = gain;
    g.connect(ch.bus);
    if (name !== 'ui') g.connect(ch.send);
    FOLEY[name](ctx, g, ctx.currentTime + 0.006 + delay);
  }

  ring(speed: number) {
    const { ctx, ch } = this;
    if (!ctx || !ch || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - this.rings < 0.02) return; // звон не должен превращаться в кашу
    this.rings = now;
    const g = ctx.createGain();
    g.connect(ch.bus);
    g.connect(ch.send);
    ring(ctx, g, now + 0.004, speed);
  }

  /** Проверка без динамиков: очередь через всю цепочку в OfflineAudioContext, возвращает пик и разницу вариантов. */
  static async measure(kind: ShotKind, world: World, shots = 30) {
    const sr = 48000;
    const len = shots * SHOT_INTERVAL + 1.5;
    const off = new OfflineAudioContext(2, Math.floor(sr * len), sr);
    const ch = buildChain(off);
    ch.volume.gain.value = 0.9;
    ch.rooms[world].gain.value = WET[world];
    for (let i = 0; i < shots; i++) {
      const pre = new OfflineAudioContext(1, Math.floor(sr * 0.62), sr);
      shot(pre, pre.destination, 0.001, kind);
      const b = await pre.startRendering();
      const d = b.getChannelData(0);
      let p = 0;
      for (const v of d) p = Math.max(p, Math.abs(v));
      const s = off.createBufferSource();
      s.buffer = b;
      const g = off.createGain();
      g.gain.value = (LEVEL[kind] / p) * (0.9 + Math.random() * 0.2);
      s.connect(g);
      g.connect(ch.bus);
      g.connect(ch.send);
      s.start(0.01 + i * SHOT_INTERVAL);
    }
    const out = await off.startRendering();
    let peak = 0, sum = 0, bad = 0;
    const d = out.getChannelData(0);
    for (const v of d) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    return { peak, rms: Math.sqrt(sum / d.length), bad };
  }
}
