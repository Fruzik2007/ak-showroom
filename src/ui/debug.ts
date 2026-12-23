/** ?debug=1: счётчик кадров и вызовов отрисовки. window.__showroom: управление для скриптов проверки. */
import type { App } from '../app';
import { AudioEngine } from '../audio/engine';
import type { Slot, StockId } from '../config/attachments';
import { VIEWS, type ViewId } from '../config/cameras';
import { SKINS } from '../config/skins';
import type { Mode } from '../core/state';
import { el, type UI } from './ui';

export function installDebug(app: App, ui: UI, overlay: boolean) {
  const info = () => ({ ...app.r.info.render, ...app.r.info.memory, programs: app.r.info.programs?.length ?? 0 });
  const api = {
    app, ui, SKINS, VIEWS, AudioEngine, info,
    /** Мгновенный выбор скина без волны. */
    skin: async (id: string) => { app.state.skin = id; const d = app.skinDef(id); app.on.skin?.(d); await app.skins.select(d, null, true); app.loop.invalidate(); },
    wave: (id: string) => app.selectSkin(id),
    wear: (v: number) => app.setWear(v),
    view: (v: ViewId) => { app.setView(v); },
    snap: () => { app.rig.snap(); app.loop.invalidate(); },
    camera: (theta: number, phi: number, radius: number) => { app.rig.place(theta, phi, radius); app.loop.invalidate(); },
    attach: (slot: Slot, id: string | null) => app.setAttachment(slot, id),
    stock: (id: StockId) => app.setStock(id),
    mode: (m: Mode) => { app.confirmWarning(); return app.machine.go(m); },
    hold: (on: boolean) => (on ? app.fire.press() : app.fire.release()),
    fps: () => app.loop.fps,
  };
  Object.assign(window, { __showroom: api });
  if (!overlay) return;
  app.loop.always = true;
  const box = el('div', '', { id: 'debug' });
  document.body.append(box);
  const gl = app.r.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'неизвестно';
  let worst = 0;
  let last = performance.now();
  const spy = (n: number) => { worst = Math.max(worst, n - last); last = n; requestAnimationFrame(spy); };
  requestAnimationFrame(spy);
  setInterval(() => {
    const i = info();
    box.textContent = `FPS ${app.loop.fps.toFixed(0)}  кадр ${app.loop.frameMs.toFixed(1)} мс  худший ${worst.toFixed(1)} мс\nвызовов ${i.calls}  треугольников ${(i.triangles / 1000).toFixed(0)} тыс.\nтекстур ${i.textures}  геометрий ${i.geometries}  программ ${i.programs}\nкачество ${app.quality.level}${app.quality.auto ? ' (авто)' : ''}  ${app.r.domElement.width}×${app.r.domElement.height}\n${gpu.slice(0, 70)}`;
    worst = 0;
  }, 500);
}
