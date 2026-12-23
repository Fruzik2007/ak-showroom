/** Синтез: функции строят граф в любом контексте, поэтому выстрелы можно заранее отрендерить в OfflineAudioContext. */
export type ShotKind = 'plain' | 'brake' | 'supp' | 'home';
type Ctx = BaseAudioContext;

const noiseCache = new WeakMap<Ctx, AudioBuffer>();
export function noise(ctx: Ctx): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

interface Burst { f: number; f2?: number; q?: number; type?: BiquadFilterType; dur: number; gain: number; attack?: number }
/** Шумовой всплеск через фильтр, частота которого может скользить. */
export function burst(ctx: Ctx, out: AudioNode, t: number, o: Burst) {
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.Q.value = o.q ?? 0.8;
  f.frequency.setValueAtTime(o.f, t);
  if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
  const g = ctx.createGain();
  const a = o.attack ?? 0.0006;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.gain, t + a);
  g.gain.exponentialRampToValueAtTime(o.gain * 0.001 + 1e-6, t + a + o.dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 1.6);
  s.stop(t + a + o.dur + 0.02);
}

/** Затухающий тон со скольжением. */
export function ping(ctx: Ctx, out: AudioNode, t: number, f: number, dur: number, gain: number, f2 = f, type: OscillatorType = 'sine') {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.75);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.0015);
  g.gain.exponentialRampToValueAtTime(gain * 0.001 + 1e-6, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function drive(ctx: Ctx, k: number) {
  const w = ctx.createWaveShaper();
  const c = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
  w.curve = c;
  return w;
}

/** Металлический лязг: пара узких шумов и негармонические призвуки. */
function clank(ctx: Ctx, out: AudioNode, t: number, f: number, gain: number) {
  burst(ctx, out, t, { f, q: 5, dur: 0.022, gain: gain * 1.5 });
  burst(ctx, out, t, { f: f * 2.3, q: 7, dur: 0.012, gain: gain });
  ping(ctx, out, t, f * 0.83, 0.045, gain * 0.22);
  ping(ctx, out, t, f * 1.47, 0.03, gain * 0.14);
}

/** Один выстрел из слоёв: щелчок, удар, низ, механика, хвост. */
export function shot(ctx: Ctx, dest: AudioNode, t: number, kind: ShotKind) {
  const r = (a: number, b: number) => a + Math.random() * (b - a);
  const p = r(0.94, 1.06);
  const mix = ctx.createGain();
  const sat = drive(ctx, kind === 'supp' ? 1.2 : 2.4);
  mix.connect(sat).connect(dest);
  if (kind === 'plain' || kind === 'brake') {
    const loud = kind === 'brake' ? 1.12 : 1;
    burst(ctx, mix, t, { f: 2600 * p, type: 'highpass', q: 0.5, dur: r(0.003, 0.005), gain: 1.5 * loud, attack: 0.0002 });
    burst(ctx, mix, t + 0.0008, { f: 5200 * p, f2: 420, type: 'lowpass', q: 0.4, dur: r(0.11, 0.14), gain: 1.25 * loud });
    burst(ctx, mix, t + 0.001, { f: 1150 * p, q: 0.9, dur: 0.05, gain: 0.9 });
    ping(ctx, mix, t, 120 * p, r(0.17, 0.21), 1.15 * loud, 45 * p);
    ping(ctx, mix, t, 210 * p, 0.05, 0.5, 80);
    if (kind === 'brake') burst(ctx, mix, t + 0.006, { f: 3400, q: 0.7, dur: 0.06, gain: 0.8 });
    burst(ctx, mix, t + 0.03, { f: 900, f2: 200, type: 'lowpass', dur: 0.42, gain: 0.16, attack: 0.02 });
  } else {
    const home = kind === 'home';
    burst(ctx, mix, t, { f: home ? 2300 : 1500, f2: 280, type: 'lowpass', q: 0.5, dur: home ? 0.10 : 0.075, gain: home ? 0.62 : 0.46, attack: 0.0016 });
    burst(ctx, mix, t + 0.002, { f: 3800, q: 0.5, dur: home ? 0.10 : 0.075, gain: home ? 0.13 : 0.07, attack: 0.004 });
    ping(ctx, mix, t, (home ? 104 : 96) * p, 0.12, home ? 0.55 : 0.42, 50);
    if (home) { ping(ctx, mix, t + 0.004, 610 * p, 0.10, 0.10); ping(ctx, mix, t + 0.007, 935 * p, 0.07, 0.07); }
  }
  // механика: откат на 25–35 мс, возврат около 80–95 мс
  const m = ctx.createGain();
  m.gain.value = kind === 'plain' || kind === 'brake' ? 0.55 : 0.8;
  m.connect(dest);
  clank(ctx, m, t + r(0.026, 0.034), 1750 * p, 0.34);
  clank(ctx, m, t + r(0.048, 0.058), 2600 * p, 0.18);
  clank(ctx, m, t + r(0.084, 0.096), 2150 * p, 0.40);
}

/** Импульс помещения: ранние отражения и темнеющий шумовой хвост. */
export function impulse(ctx: Ctx, kind: 'studio' | 'range'): AudioBuffer {
  const len = kind === 'studio' ? 0.75 : 2.6;
  const taps = kind === 'studio' ? [[7, 0.5], [13, 0.4], [21, 0.32], [34, 0.2]] : [[16, 0.7], [29, 0.55], [47, 0.6], [83, 0.42], [131, 0.4], [196, 0.3], [290, 0.24]];
  const decay = kind === 'studio' ? 9 : 2.7;
  const b = ctx.createBuffer(2, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / ctx.sampleRate;
      const cut = kind === 'studio' ? 0.35 * Math.exp(-t * 5) + 0.05 : 0.42 * Math.exp(-t * 2.2) + 0.03;
      lp += ((Math.random() * 2 - 1) - lp) * cut;
      d[i] = lp * Math.exp(-t * decay) * Math.min(1, t / 0.006);
    }
    for (const [ms, g] of taps) {
      const at = Math.floor((ms + ch * 1.7 + (ch ? 0.6 : 0)) * 0.001 * ctx.sampleRate);
      for (let k = 0; k < 90 && at + k < d.length; k++) d[at + k] += (Math.random() * 2 - 1) * g * Math.exp(-k / 22);
    }
    let e = 0;
    for (const v of d) e += v * v;
    const k = 1 / Math.sqrt(e);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
  return b;
}

export const FOLEY = {
  dry: (c: Ctx, o: AudioNode, t: number) => { clank(c, o, t, 2900, 0.20); ping(c, o, t, 1350, 0.03, 0.05); },
  selector: (c: Ctx, o: AudioNode, t: number) => { clank(c, o, t, 2200, 0.16); clank(c, o, t + 0.055, 3100, 0.20); },
  magOut: (c: Ctx, o: AudioNode, t: number) => { clank(c, o, t, 1500, 0.24); burst(c, o, t + 0.03, { f: 900, f2: 2100, q: 1.2, dur: 0.16, gain: 0.10, attack: 0.03 }); },
  magIn: (c: Ctx, o: AudioNode, t: number) => { burst(c, o, t, { f: 1700, f2: 800, q: 1.2, dur: 0.07, gain: 0.12, attack: 0.02 }); clank(c, o, t + 0.05, 1250, 0.42); ping(c, o, t + 0.05, 170, 0.09, 0.28, 90); },
  bolt: (c: Ctx, o: AudioNode, t: number) => { burst(c, o, t, { f: 1400, f2: 2600, q: 1.4, dur: 0.10, gain: 0.14, attack: 0.02 }); clank(c, o, t + 0.10, 1700, 0.34); clank(c, o, t + 0.235, 1950, 0.48); ping(c, o, t + 0.235, 210, 0.07, 0.22, 110); },
  attach: (c: Ctx, o: AudioNode, t: number) => { clank(c, o, t, 1900, 0.30); clank(c, o, t + 0.045, 2700, 0.20); ping(c, o, t, 240, 0.06, 0.14, 130); },
  detach: (c: Ctx, o: AudioNode, t: number) => { clank(c, o, t, 2500, 0.16); burst(c, o, t + 0.02, { f: 2200, f2: 900, q: 1, dur: 0.12, gain: 0.05, attack: 0.02 }); },
  stock: (c: Ctx, o: AudioNode, t: number) => { burst(c, o, t, { f: 700, f2: 1500, q: 1, dur: 0.18, gain: 0.08, attack: 0.05 }); clank(c, o, t + 0.36, 1350, 0.36); ping(c, o, t + 0.36, 150, 0.10, 0.26, 80); },
  ui: (c: Ctx, o: AudioNode, t: number) => { ping(c, o, t, 1900, 0.028, 0.035, 1500); burst(c, o, t, { f: 4200, q: 2, dur: 0.008, gain: 0.03 }); },
  wave: (c: Ctx, o: AudioNode, t: number) => burst(c, o, t, { f: 500, f2: 3600, q: 1.3, dur: 0.55, gain: 0.06, attack: 0.16 }),
  servo: (c: Ctx, o: AudioNode, t: number) => { burst(c, o, t, { f: 380, f2: 760, q: 2.5, dur: 0.6, gain: 0.07, attack: 0.1 }); ping(c, o, t, 92, 0.6, 0.05, 130, 'triangle'); },
  hit: (c: Ctx, o: AudioNode, t: number) => { const f = 700 + Math.random() * 120; ping(c, o, t, f, 0.34, 0.12); ping(c, o, t, f * 2.41, 0.2, 0.07); ping(c, o, t, f * 3.9, 0.1, 0.05); burst(c, o, t, { f: 2600, q: 1, dur: 0.02, gain: 0.2 }); },
  paper: (c: Ctx, o: AudioNode, t: number) => burst(c, o, t, { f: 1500, q: 0.8, dur: 0.03, gain: 0.09 }),
};
export type Foley = keyof typeof FOLEY;

export function ring(c: Ctx, o: AudioNode, t: number, speed: number) {
  const k = Math.min(1, speed / 2.6);
  const f = 3300 + Math.random() * 1500;
  ping(c, o, t, f, 0.10 + 0.14 * k, 0.045 * k);
  ping(c, o, t, f * 1.52, 0.07 + 0.08 * k, 0.028 * k);
  ping(c, o, t, f * 2.17, 0.05, 0.016 * k);
  burst(c, o, t, { f: 5200, q: 2, dur: 0.006, gain: 0.05 * k });
}
