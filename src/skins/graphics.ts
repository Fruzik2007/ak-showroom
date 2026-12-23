/**
 * Графика на холсте: проецируется на оружие сбоку. Верхняя половина холста для правого борта, нижняя для левого,
 * поэтому надписи читаются с обеих сторон. Координаты рисования: миллиметры, ось X вправо, ось Y вверх.
 */
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, NoColorSpace, type Texture } from 'three';

export const GFX = { x0: -460, w: 930, y0: -235, h: 310, px: 2560 };
type Ctx = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** side = 1: правый борт, дуло справа. side = -1: левый борт, дуло слева. */
function canvas(draw: (c: Ctx, side: 1 | -1) => void): HTMLCanvasElement {
  const k = GFX.px / GFX.w;
  const hh = Math.round(GFX.h * k);
  const cv = document.createElement('canvas');
  cv.width = GFX.px;
  cv.height = hh * 2;
  const c = cv.getContext('2d')!;
  for (const side of [1, -1] as const) {
    c.save();
    c.beginPath();
    c.rect(0, side === 1 ? 0 : hh, GFX.px, hh);
    c.clip();
    const left = side === 1 ? GFX.x0 : -(GFX.x0 + GFX.w);
    c.setTransform(k, 0, 0, k, -left * k, (side === 1 ? 0 : hh) + (GFX.y0 + GFX.h) * k);
    draw(c, side);
    c.restore();
  }
  return cv;
}

/** Текст в мм: x, y задают левый нижний угол, size: высота. */
function text(c: Ctx, s: string, x: number, y: number, size: number, font: string, fill: string, track = 0) {
  c.font = font.replace('$', String(size));
  c.fillStyle = fill;
  c.textBaseline = 'alphabetic';
  if ('letterSpacing' in c) c.letterSpacing = `${track}px`;
  c.fillText(s, x, -y);
}
const COND = '800 $px "Sofia Sans Extra Condensed Variable", sans-serif';
const WET = '400 $px "Rubik Wet Paint", "Golos Text Variable", sans-serif';

/** Клеймо на коробке, общее для всех скинов. Белое = гравировка. */
export function drawMarks() {
  return canvas((c, side) => {
    c.fillStyle = '#000';
    c.fillRect(-500, -100, 1000, 400);
    if (side === -1) {
      text(c, 'КУСТАРЬ-30', 96, -7.6, 13, COND, '#fff', 0.8);
      text(c, 'ОБР. 47', 160, -7.4, 6, COND, '#fff', 0.5);
      text(c, '№ 0047', -8, -27, 11, COND, '#fff', 0.6);
    } else {
      text(c, 'ТИР, ЗОНА 9', -41, -25.6, 9.4, COND, '#fff', 0.3);
      for (const [t, y] of [['0', 1.2], ['1', -8.4], ['30', -16.6]] as const) text(c, t, -86, y, 6.4, COND, '#fff');
    }
  });
}

function drawSign() {
  return canvas((c, side) => {
    const s = side;
    const X = (x: number) => x * s;
    const poly = (p: number[][], f: string) => { c.fillStyle = f; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(X(x), -y) : c.moveTo(X(x), -y))); c.closePath(); c.fill(); };
    // шевроны на прикладе и коробке
    for (let i = 0; i < 9; i++) {
      const x = -455 + i * 34;
      poly([[x, 40], [x + 17, 40], [x + 37, -100], [x + 17, -240], [x, -240], [x + 20, -100]], '#141519');
    }
    // белый щит с номером
    c.fillStyle = '#f3f1e8';
    c.fillRect(X(-142) - (s < 0 ? 206 : 0), -7, 206, 62);
    c.fillStyle = '#17181c';
    c.fillRect(X(-142) - (s < 0 ? 206 : 0), 55, 206, 3);
    c.lineWidth = 2.2;
    c.strokeStyle = '#17181c';
    c.strokeRect(X(-139) - (s < 0 ? 200 : 0), -4, 200, 56);
    text(c, s > 0 ? 'УБЕЖИЩЕ 47' : '47 КМ ТУПИК', s > 0 ? -92 : -44, -33.5, 25, COND, '#17181c', 0.6);
    text(c, s > 0 ? 'ОБЪЕЗДА НЕТ' : 'ДАЛЬШЕ ПЕШКОМ', s > 0 ? -92 : -44, -45, 11, COND, '#c02a20', 0.8);
    // крышка: красно-белая полоса
    for (let i = 0; i < 16; i++) poly([[-200 + i * 18, 6], [-191 + i * 18, 6], [-183 + i * 18, 34], [-192 + i * 18, 34]], i % 2 ? '#c62a1f' : '#f3f1e8');
    // магазин: перевёрнутый треугольник
    poly([[-46, -78], [34, -84], [2, -176]], '#c62a1f');
    poly([[-32, -88], [20, -92], [-1, -150]], '#f3f1e8');
    // стрелка на газовом блоке и цевьё
    poly([[256, -14], [256, 34], [300, 10]], '#141519');
    // царапины до металла и потёки
    const r = rng(12);
    for (let i = 0; i < 70; i++) { const x = r() * 900 - 450, y = r() * 290 - 230; c.strokeStyle = `rgba(74,60,48,${0.1 + r() * 0.25})`; c.lineWidth = 0.6 + r() * 1.8; c.beginPath(); c.moveTo(x, -y); c.lineTo(x + (r() - 0.5) * 3, -y + 6 + r() * 34); c.stroke(); }
  });
}

function drawGraffiti() {
  return canvas((c, side) => {
    const r = rng(side === 1 ? 7 : 19);
    const pal = ['#ff2f77', '#14cfc0', '#ffcf2e', '#6a3df0', '#ff7a1a', '#121316', '#ffffff'];
    const spray = (x: number, y: number, R: number, col: string, n = 260) => {
      const g = c.createRadialGradient(x, -y, 0, x, -y, R);
      g.addColorStop(0, col); g.addColorStop(0.55, `${col}cc`); g.addColorStop(1, `${col}00`);
      c.fillStyle = g; c.fillRect(x - R, -y - R, R * 2, R * 2);
      c.fillStyle = col;
      for (let i = 0; i < n; i++) { const a = r() * 6.28, d = R * (0.5 + r() * 0.75); c.beginPath(); c.arc(x + Math.cos(a) * d, -y + Math.sin(a) * d, 0.15 + r() * 0.55, 0, 7); c.fill(); }
    };
    const drip = (x: number, y: number, len: number, w: number, col: string) => { c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = w; c.beginPath(); c.moveTo(x, -y); c.lineTo(x, -y + len); c.stroke(); c.fillStyle = col; c.beginPath(); c.arc(x, -y + len, w * 0.85, 0, 7); c.fill(); };
    for (let i = 0; i < 26; i++) spray(-450 + i * 37 + r() * 20, -215 + r() * 260, 24 + r() * 42, pal[Math.floor(r() * 5)], 160);
    // стрелы и полосы
    for (let i = 0; i < 7; i++) {
      const x = -430 + r() * 820, y = -110 + r() * 130, col = pal[Math.floor(r() * 6)];
      c.strokeStyle = col; c.lineWidth = 5 + r() * 5; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x, -y);
      let px = x, py = y; for (let k = 0; k < 4; k++) { px += 14 + r() * 26; py += (r() - 0.5) * 50; c.lineTo(px, -py); } c.stroke();
      drip(px, py, 10 + r() * 24, 1.8, col);
    }
    const tag = (s: string, x: number, y: number, size: number, fill: string, line: string, rot: number) => {
      c.save(); c.translate(x, -y); c.rotate(rot); c.font = WET.replace('$', String(size)); c.lineJoin = 'round';
      c.strokeStyle = '#0d0d10'; c.lineWidth = size * 0.24; c.strokeText(s, size * 0.05, size * 0.06);
      c.strokeStyle = line; c.lineWidth = size * 0.13; c.strokeText(s, 0, 0);
      const g = c.createLinearGradient(0, -size, 0, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, fill); g.addColorStop(1, fill); c.fillStyle = g; c.fillText(s, 0, 0); c.restore();
    };
    const L = side === 1;
    tag('КУСТАРЬ', L ? -200 : -62, -49, 52, '#ff2f77', '#ffffff', -0.03);
    tag('ДЫМ', L ? -420 : 250, -70, 60, '#14cfc0', '#121316', L ? 0.05 : -0.05);
    tag('47', L ? -40 : -12, -165, 62, '#ffcf2e', '#6a3df0', L ? 0.24 : -0.24);
    tag('НЕ СПАТЬ', L ? 72 : -248, -20, 34, '#ffcf2e', '#121316', 0);
    // корона
    c.strokeStyle = '#ffcf2e'; c.lineWidth = 4; c.lineJoin = 'round'; const kx = L ? -330 : 300; c.beginPath(); [[0, 0], [2, 24], [12, 10], [20, 28], [28, 10], [38, 24], [40, 0], [0, 0]].forEach(([x, y], i) => (i ? c.lineTo(kx + x, 8 - y) : c.moveTo(kx + x, 8 - y))); c.stroke();
    for (let i = 0; i < 46; i++) drip(-440 + r() * 860, -190 + r() * 210, 8 + r() * 34, 0.9 + r() * 1.5, pal[Math.floor(r() * 7)]);
    for (let i = 0; i < 1400; i++) { c.fillStyle = pal[Math.floor(r() * 7)]; c.beginPath(); c.arc(-460 + r() * 930, -(-235 + r() * 310), 0.2 + r() * 0.9, 0, 7); c.fill(); }
  });
}

/** Растительный орнамент. R: выступающий рисунок, A: область гравировки. */
function drawOrnament() {
  return canvas((c) => {
    c.fillStyle = '#000';
    c.fillRect(-500, -100, 1000, 400);
    c.fillStyle = '#fff';
    c.strokeStyle = '#fff';
    c.lineCap = 'round';
    const leaf = (x: number, y: number, a: number, len: number, w: number) => {
      c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0);
      c.bezierCurveTo(len * 0.25, -w, len * 0.75, -w * 0.9, len, w * 0.25); c.bezierCurveTo(len * 0.7, w * 0.35, len * 0.3, w * 0.6, 0, 0); c.fill();
      c.strokeStyle = '#000'; c.lineWidth = 0.55; c.beginPath(); c.moveTo(len * 0.12, 0); c.quadraticCurveTo(len * 0.5, -w * 0.32, len * 0.88, w * 0.1); c.stroke(); c.strokeStyle = '#fff'; c.restore();
    };
    const scroll = (cx: number, cy: number, R: number, dir: number, a0: number) => {
      const N = 90, turns = 1.75; let px = 0, py = 0;
      for (let i = 0; i <= N; i++) {
        const t = i / N, a = a0 + dir * t * turns * 6.283, r = R * Math.pow(1 - t, 0.82) + 0.7; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i) { c.lineWidth = 0.9 + 2.4 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.1)) * (R / 22); c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); }
        if (i % 9 === 4 && t < 0.72) { const ta = a + dir * 1.57; leaf(x, y, ta - dir * 0.95, R * 0.46 * (1 - t * 0.7), R * 0.16 * dir); if (i % 18 === 4) leaf(x, y, ta + dir * 1.15, R * 0.26 * (1 - t * 0.6), -R * 0.10 * dir); }
        px = x; py = y;
      }
      c.beginPath(); c.arc(cx, cy, R * 0.13, 0, 7); c.fill();
      for (let k = 0; k < 5; k++) leaf(cx, cy, k * 1.257 + a0, R * 0.30, R * 0.11);
    };
    const H = 31;
    for (let row = 0; row < 11; row++) {
      const y = -60 + row * H, off = (row % 2) * 24;
      for (let i = -1; i < 21; i++) {
        const x = -470 + i * 48 + off, up = i % 2 === 0;
        scroll(x + 12, y + (up ? -1.5 : 1.5), 14.2, up ? 1 : -1, up ? Math.PI * 0.9 : -Math.PI * 0.9);
        leaf(x + 30, y + (up ? 9 : -9), up ? -0.5 : 0.5, 17, up ? 5 : -5); leaf(x + 33, y + (up ? 2 : -2), up ? 0.35 : -0.35, 14, up ? 4 : -4);
        c.beginPath(); c.arc(x + 36, y + (up ? -10 : 10), 1.7, 0, 7); c.fill(); c.beginPath(); c.arc(x + 31.5, y + (up ? -11.5 : 11.5), 1.0, 0, 7); c.fill();
      }
    }
  });
}

const cache = new Map<string, Texture>();

function toTexture(cv: HTMLCanvasElement, srgb: boolean): Texture {
  const t = new CanvasTexture(cv);
  t.flipY = false;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 4;
  return t;
}

export function marksTexture() {
  if (!cache.has('marks')) cache.set('marks', toTexture(drawMarks(), false));
  return cache.get('marks')!;
}

/** Графика тяжёлая, поэтому живёт только на время генерации скина. */
export async function makeGraphics(kind: 'sign' | 'graffiti' | 'ornament'): Promise<Texture> {
  if (kind === 'graffiti') await document.fonts.load('400 40px "Rubik Wet Paint"', 'КУСТАРЬ47').catch(() => undefined);
  await document.fonts.load('800 40px "Sofia Sans Extra Condensed Variable"', 'УБЕЖИЩЕ 47').catch(() => undefined);
  return toTexture(kind === 'sign' ? drawSign() : kind === 'graffiti' ? drawGraffiti() : drawOrnament(), kind !== 'ornament');
}
