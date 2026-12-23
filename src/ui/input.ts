/** Мышь, касания и клавиатура. ЛКМ в студии только вращает: стрелять можно лишь в режимах «Тест огня» и «От первого лица». */
import type { App } from '../app';
import { MODES } from '../core/state';
import type { UI } from './ui';

export function bindInput(app: App, ui: UI) {
  const cv = app.canvas;
  const pts = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let pinch = 0;
  let lastPick = 0;
  let locked = false;
  const mode = () => app.machine.mode;
  const firing = () => mode() === 'fire' && !app.touch;

  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('pointerdown', () => app.audio.unlock(), { capture: true });

  // Кнопки мыши в стрельбе слушаем через mousedown: pointerdown приходит только для первой зажатой кнопки,
  // и выстрел с удержанным прицеливанием терялся бы.
  let touchAt = -1e4;
  cv.addEventListener('mousedown', (e) => {
    if (performance.now() - touchAt < 800) return; // это эхо касания
    if (mode() === 'fpv') {
      if (!locked) { void ui.lockPointer(); return; }
      if (e.button === 0) { ui.hideResult(); app.fire.press(); }
      if (e.button === 2) app.fpv!.aiming = true;
    } else if (firing()) {
      if (e.button === 0) app.fire.press();
      if (e.button === 2) app.rig.dragging = true;
    }
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) app.fire.release();
    if (e.button === 2) { if (app.fpv) app.fpv.aiming = false; if (mode() === 'fire') app.rig.dragging = false; }
  });

  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') touchAt = performance.now();
    if (mode() === 'fpv') return;
    cv.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    app.on.label?.(null, 0, 0);
    // в режиме огня ЛКМ стреляет, а камеру вращает правая кнопка
    if (firing() && e.button === 0) { if (e.pointerType !== 'mouse') app.fire.press(); return; }
    app.rig.dragging = true;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });

  cv.addEventListener('pointermove', (e) => {
    if (mode() === 'fpv') { if (locked) app.fpv?.look(e.movementX, e.movementY); return; }
    const p = pts.get(e.pointerId);
    if (p) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (!app.rig.dragging) return;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) app.rig.zoom(pinch / d);
        pinch = d;
        app.rig.rotate(dx * 0.5, dy * 0.5);
      } else app.rig.rotate(dx, dy);
      if (moved > 6 && app.view) app.view = null;
      app.loop.invalidate();
    } else if (e.pointerType === 'mouse' && mode() !== 'fire') {
      const now = performance.now();
      if (now - lastPick < 45) return;
      lastPick = now;
      const n = app.pickAt(e.clientX, e.clientY);
      app.on.label?.(n, e.clientX, e.clientY);
      cv.style.cursor = n && mode() === 'exploded' ? 'zoom-in' : '';
    }
  });

  const up = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') { touchAt = performance.now(); app.fire.release(); }
    const had = pts.delete(e.pointerId);
    if (pts.size === 0) app.rig.dragging = false;
    pinch = 0;
    if (had && e.type === 'pointerup' && moved < 6 && mode() !== 'fire' && mode() !== 'fpv' && e.button === 0) {
      const n = app.pickAt(e.clientX, e.clientY);
      if (n && mode() === 'exploded') app.focusPart(n);
      else if (n && e.pointerType !== 'mouse') app.on.label?.(n, e.clientX, e.clientY);
    }
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => app.on.label?.(null, 0, 0));
  cv.addEventListener('dblclick', () => { if (mode() === 'studio') app.setView('overview'); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (mode() === 'fpv') return; app.rig.zoom(Math.exp(Math.sign(e.deltaY) * Math.min(80, Math.abs(e.deltaY)) * 0.0016)); app.loop.invalidate(); }, { passive: false });

  document.addEventListener('pointerlockchange', () => {
    const was = locked;
    locked = document.pointerLockElement === cv;
    ui.setLocked(locked);
    if (was && !locked) {
      app.fire.release();
      if (app.fpv) app.fpv.aiming = false;
      if (mode() === 'fpv') ui.go('studio'); // Esc в тире браузер отдаёт только так
    }
  });
  app.machine.on((n) => { if (n !== 'fpv' && document.pointerLockElement) document.exitPointerLock(); app.rig.dragging = false; pts.clear(); });

  // очередь не должна продолжаться, пока вкладка не в фокусе
  addEventListener('blur', () => app.fire.release());
  document.addEventListener('visibilitychange', () => { if (document.hidden) app.fire.release(); });

  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    const typing = t.matches?.('input, select, textarea') || !!t.closest?.('dialog');
    const armed = mode() === 'fire' || mode() === 'fpv';
    if (e.code === 'Escape' && !typing) { if (mode() !== 'studio') ui.go('studio'); else if (ui.collapsed) ui.toggleCollapse(false); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || typing) return;
    if (armed && e.code === 'Space') { e.preventDefault(); if (!e.repeat) { ui.hideResult(); app.fire.press(); } return; }
    if (e.repeat && !e.code.startsWith('Arrow')) return;
    if (armed && e.code === 'KeyR') { app.fire.reload(); return; }
    if (mode() === 'fpv') {
      if (/^Digit[123]$/.test(e.code)) app.fpv!.lookAt(Number(e.code[5]) - 1);
      if (e.code === 'KeyN') { app.fx.clearHoles(); ui.hideResult(); }
      if (e.code === 'KeyM') ui.toggleSound();
      return;
    }
    const step = 26;
    switch (e.code) {
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown':
        if (t !== cv && t !== document.body) return;
        e.preventDefault();
        app.rig.rotate(e.code === 'ArrowLeft' ? step : e.code === 'ArrowRight' ? -step : 0, e.code === 'ArrowUp' ? step : e.code === 'ArrowDown' ? -step : 0);
        app.loop.invalidate();
        break;
      case 'Equal': case 'NumpadAdd': app.rig.zoom(0.88); app.loop.invalidate(); break;
      case 'Minus': case 'NumpadSubtract': app.rig.zoom(1.14); app.loop.invalidate(); break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5': ui.go(MODES[Number(e.code[5]) - 1]); break;
      case 'KeyF': ui.go('fire'); break;
      case 'KeyH': if (!armed) ui.toggleCollapse(); break;
      case 'KeyM': ui.toggleSound(); break;
      case 'KeyP': if (!armed) void ui.photo(); break;
    }
  });
  addEventListener('keyup', (e) => { if (e.code === 'Space') app.fire.release(); });
}
