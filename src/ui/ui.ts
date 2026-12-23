/** Интерфейс: обычный DOM поверх холста. Состояние хранит App, здесь только отображение и ввод. */
import { Color } from 'three';
import type { App } from '../app';
import { ATTACHMENTS, SLOTS, STOCKS } from '../config/attachments';
import { VIEWS, type ViewId } from '../config/cameras';
import { RANGE_CFG } from '../config/fire';
import { CUSTOM_PATTERNS, SKINS, type PatternId, type SkinDef } from '../config/skins';
import { MAG_SIZE, STAT_MAX, type StatKey, type Stats } from '../config/stats';
import { PART_NAMES, T } from '../config/strings';
import type { QualityLevel } from '../core/quality';
import { MODES, type Mode } from '../core/state';
import type { BurstResult } from '../fire/Fpv';
import { customDef, randomCustom, type CustomState } from '../skins/custom';
import { ICON } from './icons';
import { bindInput } from './input';
import { swatch } from './swatch';

const RARE = { common: '#b9bfc7', uncommon: '#7fc98a', rare: '#6aa9f0', epic: '#c58af2', legendary: '#f2b84b' };
type Attrs = Record<string, string | boolean>;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', attrs: Attrs = {}, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const [k, v] of Object.entries(attrs)) if (v !== false) e.setAttribute(k, v === true ? '' : v);
  if (html) e.innerHTML = html;
  return e;
}
const button = (cls: string, label: string, html: string, attrs: Attrs = {}) => el('button', cls, { type: 'button', 'aria-label': label, ...attrs }, html);

export class UI {
  readonly root = el('div', '', { id: 'ui' });
  collapsed = false;
  private modeBtn = new Map<Mode, HTMLButtonElement>();
  private viewBtn = new Map<ViewId, HTMLButtonElement>();
  private skinBtn = new Map<string, HTMLButtonElement>();
  private strips: Record<'skins' | 'attachments' | 'stock', HTMLElement>;
  private tabBtn: Record<string, HTMLButtonElement> = {};
  private name = el('h2');
  private rarity = el('p', 'rarity');
  private stat = new Map<StatKey, { row: HTMLElement; b: HTMLElement; shown: number; goal: number; base: number }>();
  private wearOut = el('output', '', { 'aria-live': 'off' });
  private dock = el('section', 'dock glass slide down', { 'aria-label': 'Настройка винтовки' });
  private tip = el('div', 'tip', { 'aria-hidden': 'true' });
  private toastBox = el('div', 'toast glass', { role: 'status' });
  private explode = el('div', 'explode glass slide down', { hidden: true });
  private editor = el('section', 'editor glass slide right', { hidden: true, 'aria-label': T.custom.title });
  private menu = el('div', 'menu glass', { hidden: true, role: 'menu' });
  private ammo = el('div', 'ammo', { 'aria-hidden': 'true' });
  private ammoNum = el('b');
  private ammoNote = el('p');
  private belt = el('div', 'belt');
  private gate = el('div', 'gate hit', { hidden: true });
  private mark = el('div', 'mark');
  private result = el('section', 'result glass', { 'aria-live': 'polite' });
  private warn = el('dialog', '', { 'aria-labelledby': 'warn-title' });
  private soundBtn!: HTMLButtonElement;
  private hideBtn!: HTMLButtonElement;
  private pending: Mode | null = null;
  private toastTimer = 0;
  private resultTimer = 0;
  private raf = 0;
  private refreshEditor: () => void = () => undefined;

  constructor(private app: App) {
    const r = this.root;
    if (app.touch) r.classList.add('touch');
    r.append(el('h1', 'brand slide left', {}, T.title));
    r.append(this.buildModes(), this.buildTools(), this.menu, this.buildViews(), this.buildInfo());
    this.strips = { skins: el('div', 'strip', { role: 'tabpanel' }), attachments: el('div', 'strip', { role: 'tabpanel', hidden: true }), stock: el('div', 'strip', { role: 'tabpanel', hidden: true }) };
    this.buildDock();
    this.buildExplode();
    this.buildEditor();
    r.append(this.dock, this.explode, this.editor, this.buildHud(), this.tip, this.toastBox, this.buildWarn());
    document.body.append(r);
    this.bind();
    bindInput(app, this);
    addEventListener('resize', () => this.insets());
    this.insets();
  }

  // --- сборка

  private buildModes() {
    const n = el('nav', 'modes glass slide', { 'aria-label': 'Режимы' });
    for (const m of MODES) {
      if (m === 'fpv' && this.app.touch) continue;
      const b = button('', T.modes[m], T.modes[m], { 'aria-pressed': String(m === 'studio') });
      b.onclick = () => this.go(m);
      this.modeBtn.set(m, b);
      n.append(b);
    }
    return n;
  }

  private buildTools() {
    const box = el('div', 'tools');
    const photo = button('tool glass slide', T.photo, ICON.photo, { title: T.photo });
    photo.onclick = () => void this.photo();
    const q = button('tool glass slide', T.settings, ICON.quality, { title: T.settings, 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
    q.onclick = () => { this.menu.hidden = !this.menu.hidden; q.setAttribute('aria-expanded', String(!this.menu.hidden)); };
    addEventListener('pointerdown', (e) => { if (!this.menu.hidden && !(e.target as Element).closest?.('.menu, .tool')) { this.menu.hidden = true; q.setAttribute('aria-expanded', 'false'); } });
    this.soundBtn = button('tool glass', T.sound, ICON.soundOn);
    this.soundBtn.onclick = () => this.toggleSound();
    this.hideBtn = button('tool glass', T.collapse, ICON.hide, { title: T.collapse, 'aria-pressed': 'false' });
    this.hideBtn.onclick = () => this.toggleCollapse();
    for (const l of ['auto', 'high', 'medium', 'low'] as const) {
      const b = button('', T.quality[l], T.quality[l], { role: 'menuitemradio', 'data-q': l });
      b.onclick = () => { this.app.quality.set(l as QualityLevel | 'auto'); this.syncQuality(); this.app.audio.foley('ui'); };
      this.menu.append(b);
    }
    box.append(photo, q, this.soundBtn, this.hideBtn);
    this.syncSound();
    this.syncQuality();
    return box;
  }

  private buildViews() {
    const n = el('nav', 'views slide left', { 'aria-label': 'Ракурсы' });
    for (const v of Object.keys(VIEWS) as ViewId[]) {
      const b = button('', T.views[v], T.views[v], { 'aria-pressed': String(v === 'overview') });
      b.onclick = () => { this.app.audio.foley('ui'); this.app.setView(v); this.syncViews(); };
      this.viewBtn.set(v, b);
      n.append(b);
    }
    return n;
  }

  private buildInfo() {
    const a = el('aside', 'info slide right', { 'aria-label': 'Характеристики' });
    const box = el('div', 'stats');
    const s = this.app.stats;
    for (const k of Object.keys(T.stats) as StatKey[]) {
      const row = el('div', 'stat');
      const b = el('b');
      row.append(el('span', '', {}, T.stats[k]), b, el('i'));
      this.stat.set(k, { row, b, shown: s[k], goal: s[k], base: s[k] });
      box.append(row);
    }
    a.append(this.name, this.rarity, box);
    this.paintStats();
    return a;
  }

  private buildDock() {
    const head = el('div', 'head');
    const tabs = el('div', 'tabs', { role: 'tablist' });
    for (const k of ['skins', 'attachments', 'stock'] as const) {
      const b = button('', T.tabs[k], T.tabs[k], { role: 'tab', 'aria-selected': String(k === 'skins') });
      b.onclick = () => { this.app.audio.foley('ui'); this.tab(k); };
      this.tabBtn[k] = b;
      tabs.append(b);
    }
    const wear = el('div', 'wear');
    const input = el('input', 'range', { type: 'range', min: '0', max: '100', step: '1', id: 'wear', value: String(Math.round(this.app.state.wear * 100)) });
    const sync = () => {
      const v = Number(input.value);
      const step = T.wearSteps[Math.min(4, Math.floor(v / 20.001))];
      this.wearOut.textContent = `${step}, ${v} %`;
      input.setAttribute('aria-valuetext', this.wearOut.textContent);
    };
    input.oninput = () => { this.app.setWear(Number(input.value) / 100); sync(); };
    sync();
    wear.append(el('label', '', { for: 'wear' }, T.wear), input, this.wearOut);
    head.append(tabs, wear);

    let group = '';
    for (const d of SKINS) {
      if (group && group !== d.group) this.strips.skins.append(el('span', 'gapper', { 'aria-hidden': 'true' }));
      group = d.group;
      const b = button('skin', `${d.name}, ${T.rarity[d.rarity].toLowerCase()}`, '', { title: d.name, 'aria-pressed': 'false' });
      b.style.background = swatch(d);
      b.style.setProperty('--rare', RARE[d.rarity]);
      b.onclick = () => { this.editor.hidden = true; this.root.classList.remove('has-editor'); void this.app.selectSkin(d.id); };
      this.skinBtn.set(d.id, b);
      this.strips.skins.append(b);
    }
    this.strips.skins.append(el('span', 'gapper', { 'aria-hidden': 'true' }));
    const own = button('skin own', T.custom.title, `<span>${T.custom.title}</span>`, { title: T.custom.title, 'aria-pressed': 'false' });
    own.onclick = () => { this.openEditor(!!this.editor.hidden); if (this.app.state.skin !== 'custom') void this.app.setCustom(this.app.custom, true); };
    this.skinBtn.set('custom', own);
    this.strips.skins.append(own);
    this.paintOwn(customDef(this.app.custom));

    for (const s of SLOTS) {
      const box = el('div', 'slot', { role: 'group', 'aria-label': T.slots[s] });
      const row = el('div');
      for (const a of ATTACHMENTS.filter((x) => x.slot === s)) {
        const b = button('pick', a.name, a.name, { title: a.note, 'data-att': a.id, 'aria-pressed': 'false' });
        b.onclick = () => { this.app.setAttachment(s, this.app.weapon.slots[s] === a.id ? null : a.id); this.syncAttachments(); };
        row.append(b);
      }
      box.append(el('h3', '', {}, T.slots[s]), row);
      this.strips.attachments.append(box);
    }
    for (const s of STOCKS) {
      const b = button('stockcard', s.name, `<b>${s.name}</b><span>${s.note}</span>`, { 'data-stock': s.id, 'aria-pressed': 'false' });
      b.onclick = () => { this.app.setStock(s.id); this.syncAttachments(); };
      this.strips.stock.append(b);
    }
    this.dock.append(head, ...Object.values(this.strips));
    for (const s of Object.values(this.strips)) s.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { s.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    this.syncAttachments();
  }

  private buildExplode() {
    const input = el('input', 'range', { type: 'range', min: '0', max: '100', value: '100', id: 'explode' });
    const out = el('output', '', {}, '100 %');
    const sync = () => { this.app.explodeSlider = Number(input.value) / 100; out.textContent = `${input.value} %`; input.style.setProperty('--p', input.value); };
    input.oninput = sync;
    sync();
    this.explode.append(el('label', '', { for: 'explode' }, T.explode), input, out);
  }

  private buildEditor() {
    const e = this.editor;
    const head = el('header');
    const close = button('', T.close, ICON.close);
    close.onclick = () => this.openEditor(false);
    head.append(el('h2', '', {}, T.custom.title), close);
    e.append(head);
    const row = (label: string, id: string) => { const r = el('div', 'row'); r.append(el('label', '', { for: id }, label)); e.append(r); return r; };
    const sel = el('select', '', { id: 'c-pattern' });
    for (const p of CUSTOM_PATTERNS) sel.append(new Option(p.label, p.id));
    row(T.custom.pattern, 'c-pattern').append(sel);
    const colors = el('div', 'colors');
    const pickers = [0, 1, 2].map((i) => { const c = el('input', '', { type: 'color', id: `c-color${i}`, 'aria-label': `${T.custom.color} ${i + 1}` }); colors.append(c); return c; });
    row(T.custom.color, 'c-color0').append(colors);
    const slider = (label: string, id: string, min: number, max: number) => { const s = el('input', 'range', { type: 'range', id, min: String(min), max: String(max), step: '1' }); row(label, id).append(s); return s; };
    const scale = slider(T.custom.scale, 'c-scale', 50, 200);
    const gloss = slider(T.custom.gloss, 'c-gloss', -60, 80);
    const seed = slider(T.custom.seed, 'c-seed', 1, 999);
    const paint = () => { for (const s of [scale, gloss, seed]) s.style.setProperty('--p', String(((Number(s.value) - Number(s.min)) / (Number(s.max) - Number(s.min))) * 100)); };
    let timer = 0;
    const push = () => {
      paint();
      const c: CustomState = { pattern: sel.value as PatternId, colors: pickers.map((p) => p.value) as CustomState['colors'], scale: Number(scale.value) / 100, gloss: Number(gloss.value) / 100, seed: Number(seed.value) };
      this.paintOwn(customDef(c));
      clearTimeout(timer);
      timer = window.setTimeout(() => void this.app.setCustom(c), 110);
    };
    for (const i of [sel, ...pickers, scale, gloss, seed]) i.addEventListener('input', push);
    this.refreshEditor = () => {
      const c = this.app.custom;
      sel.value = c.pattern;
      pickers.forEach((p, i) => { p.value = c.colors[i]; });
      scale.value = String(Math.round(c.scale * 100));
      gloss.value = String(Math.round(c.gloss * 100));
      seed.value = String(c.seed);
      paint();
    };
    const acts = el('div', 'acts');
    const rnd = button('btn main', T.custom.random, `${ICON.dice}${T.custom.random}`);
    rnd.onclick = () => { const c = randomCustom(); void this.app.setCustom(c, true); this.refreshEditor(); this.paintOwn(customDef(c)); };
    const share = button('btn', T.custom.share, `${ICON.link}Ссылка`);
    share.onclick = async () => {
      await new Promise((r) => setTimeout(r, 220)); // адрес обновляется с небольшой задержкой
      try { await navigator.clipboard.writeText(location.href); this.toast(T.custom.shared); } catch { this.toast(T.custom.shareManual); }
    };
    acts.append(rnd, share);
    e.append(acts);
    this.refreshEditor();
  }

  private buildHud() {
    const h = el('div', 'hud');
    const leave = button('btn leave', T.fire.back, `${ICON.back}${T.fire.back}`);
    leave.onclick = () => this.go('studio');
    for (let i = 0; i < MAG_SIZE; i++) this.belt.append(el('i'));
    this.ammo.append(this.ammoNum, this.belt, this.ammoNote);
    const keys = el('p', 'keys', {}, [T.fire.hold, T.fire.reload, T.fire.exit].map((s) => `<span>${s}</span>`).join(''));
    const fire = button('trigger', T.fire.fireBtn, T.fire.fireBtn);
    fire.addEventListener('pointerdown', (e) => { fire.setPointerCapture(e.pointerId); this.app.audio.unlock(); this.app.fire.press(); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) fire.addEventListener(ev, () => this.app.fire.release());
    fire.addEventListener('contextmenu', (e) => e.preventDefault());
    const reload = button('btn reload', T.fire.reloadBtn, T.fire.reloadBtn);
    reload.onclick = () => this.app.fire.reload();
    const lock = button('btn main', T.fpv.lock, T.fpv.lock);
    lock.onclick = () => void this.lockPointer();
    this.gate.append(lock, el('p', '', {}, T.fpv.lockSub));
    h.append(leave, keys, this.ammo, fire, reload, el('div', 'cross', { 'aria-hidden': 'true' }, '<i></i><i></i><i></i><i></i>'), this.mark, this.result, this.gate);
    // «В студию» должна остаться доступной поверх заставки тира
    h.append(leave);
    this.setAmmo(MAG_SIZE, false);
    return h;
  }

  private buildWarn() {
    const d = this.warn;
    d.append(el('h2', '', { id: 'warn-title' }, T.warn.title), el('p', '', {}, T.warn.body));
    const acts = el('div', 'acts');
    const ok = button('btn main', T.warn.ok, T.warn.ok);
    const calm = button('btn', T.warn.calm, T.warn.calm);
    const no = button('btn', T.warn.cancel, T.warn.cancel);
    const accept = (soft: boolean) => { this.app.confirmWarning(); this.app.setCalm(soft || this.app.reduced); d.close(); if (this.pending) this.go(this.pending); };
    ok.onclick = () => accept(false);
    calm.onclick = () => accept(true);
    no.onclick = () => d.close();
    acts.append(ok, calm, no);
    d.append(acts);
    return d;
  }

  // --- события приложения

  private bind() {
    const a = this.app;
    a.on = {
      mode: (m) => this.syncMode(m),
      skin: (d) => this.syncSkin(d),
      stats: (s) => this.setStats(s),
      ammo: (n, r) => this.setAmmo(n, r),
      label: (n, x, y) => this.setTip(n, x, y),
      result: (r) => this.showResult(r),
      hit: () => { this.mark.classList.remove('on'); void this.mark.offsetWidth; this.mark.classList.add('on'); },
      aim: (on) => this.root.classList.toggle('aim', on),
      quality: () => this.syncQuality(),
      warn: (m) => { this.pending = m; this.warn.showModal(); },
    };
    this.syncSkin(a.skinDef(a.state.skin));
  }

  go(m: Mode) {
    this.app.audio.unlock();
    if (!this.app.machine.go(m)) return;
    if (m === 'fpv') void this.lockPointer();
  }

  async lockPointer() {
    try { await (this.app.canvas.requestPointerLock() as unknown as Promise<void> | undefined); } catch { /* браузер просит подождать после Esc: заставка остаётся, можно нажать ещё раз */ }
  }

  /** Тир ждёт захвата мыши: пока его нет, видна заставка. */
  setLocked(on: boolean) { this.gate.hidden = on || this.app.machine.mode !== 'fpv'; }

  private syncMode(m: Mode) {
    const armed = m === 'fire' || m === 'fpv';
    this.root.classList.toggle('quiet', armed);
    this.root.classList.toggle('armed', armed);
    this.root.classList.toggle('fpv', m === 'fpv');
    this.root.classList.toggle('has-explode', m === 'exploded');
    if (!armed) { this.result.classList.remove('on'); this.root.classList.remove('aim'); }
    this.explode.hidden = m !== 'exploded';
    if (m !== 'studio') this.openEditor(false);
    this.modeBtn.forEach((b, k) => b.setAttribute('aria-pressed', String(k === m)));
    this.setLocked(!!document.pointerLockElement);
    this.syncViews();
    this.insets();
  }

  private syncViews() { this.viewBtn.forEach((b, v) => b.setAttribute('aria-pressed', String(this.app.view === v))); }

  private syncSkin(d: SkinDef) {
    this.name.textContent = d.name;
    this.name.title = d.note;
    this.rarity.textContent = T.rarity[d.rarity];
    this.rarity.style.setProperty('--rare', RARE[d.rarity]);
    this.skinBtn.forEach((b, id) => b.setAttribute('aria-pressed', String(id === d.id)));
    if (d.id === 'custom') this.paintOwn(d);
    const b = this.skinBtn.get(d.id)!;
    const s = this.strips.skins;
    const x = b.offsetLeft - s.offsetLeft;
    if (x < s.scrollLeft + 60 || x + 72 > s.scrollLeft + s.clientWidth - 60) s.scrollTo({ left: x - s.clientWidth / 2 + 36, behavior: this.app.reduced ? 'auto' : 'smooth' });
    const css = document.documentElement.style;
    css.setProperty('--accent', d.accent);
    const c = new Color(d.accent);
    css.setProperty('--on-accent', c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722 > 0.18 ? '#121316' : '#ffffff');
  }

  private paintOwn(d: SkinDef) { const b = this.skinBtn.get('custom')!; b.style.background = swatch(d); b.style.setProperty('--rare', d.accent); }

  private syncAttachments() {
    const w = this.app.weapon;
    this.dock.querySelectorAll<HTMLElement>('[data-att]').forEach((b) => b.setAttribute('aria-pressed', String(Object.values(w.slots).includes(b.dataset.att!))));
    this.dock.querySelectorAll<HTMLElement>('[data-stock]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.stock === w.stock)));
  }

  private syncQuality() {
    const q = this.app.quality;
    this.menu.querySelectorAll<HTMLElement>('[data-q]').forEach((b) => {
      b.setAttribute('aria-checked', String(q.auto ? b.dataset.q === 'auto' : b.dataset.q === q.level));
      if (b.dataset.q === 'auto') b.textContent = q.auto ? `${T.quality.auto}: ${T.quality[q.level].toLowerCase()}` : T.quality.auto;
    });
  }

  private syncSound() {
    const m = this.app.audio.muted;
    this.soundBtn.innerHTML = m ? ICON.soundOff : ICON.soundOn;
    this.soundBtn.setAttribute('aria-pressed', String(!m));
    this.soundBtn.setAttribute('aria-label', m ? T.soundOff : T.soundOn);
    this.soundBtn.title = m ? T.soundOff : T.soundOn;
  }

  toggleSound() { this.app.setMuted(!this.app.audio.muted); this.syncSound(); }

  toggleCollapse(force?: boolean) {
    this.collapsed = force ?? !this.collapsed;
    this.root.classList.toggle('off', this.collapsed);
    this.hideBtn.innerHTML = this.collapsed ? ICON.show : ICON.hide;
    const t = this.collapsed ? T.expand : T.collapse;
    this.hideBtn.setAttribute('aria-label', t);
    this.hideBtn.setAttribute('aria-pressed', String(this.collapsed));
    this.hideBtn.title = t;
    this.menu.hidden = true;
    this.insets();
  }

  private tab(k: 'skins' | 'attachments' | 'stock') {
    for (const [n, s] of Object.entries(this.strips)) { s.hidden = n !== k; this.tabBtn[n].setAttribute('aria-selected', String(n === k)); }
    if (k !== 'skins') this.openEditor(false);
  }

  private openEditor(on: boolean) {
    this.editor.hidden = !on;
    this.root.classList.toggle('has-editor', on);
    if (on) this.refreshEditor();
  }

  // --- числа бегут к новому значению

  private setStats(s: Stats) {
    this.syncAttachments();
    this.stat.forEach((e, k) => {
      if (e.goal === s[k]) return;
      const better = k === 'noise' ? s[k] < e.goal : s[k] > e.goal;
      e.row.classList.remove('up', 'down');
      e.row.classList.add(better ? 'up' : 'down');
      setTimeout(() => e.row.classList.remove('up', 'down'), 900);
      e.goal = s[k];
    });
    if (this.app.reduced) { this.stat.forEach((e) => { e.shown = e.goal; }); this.paintStats(); return; }
    cancelAnimationFrame(this.raf);
    const step = () => {
      let more = false;
      this.stat.forEach((e) => { const d = e.goal - e.shown; if (Math.abs(d) < 0.4) e.shown = e.goal; else { e.shown += d * 0.16; more = true; } });
      this.paintStats();
      if (more) this.raf = requestAnimationFrame(step);
    };
    step();
  }

  private paintStats() {
    this.stat.forEach((e, k) => {
      const unit = k === 'rpm' ? T.units.rpm : k === 'velocity' ? T.units.velocity : '';
      e.b.innerHTML = `${Math.round(e.shown)}${unit ? `<small>${unit}</small>` : ''}`;
      e.row.style.setProperty('--v', String(Math.min(1, e.goal / STAT_MAX[k])));
    });
  }

  private setAmmo(n: number, reloading: boolean) {
    this.ammoNum.textContent = String(n);
    [...this.belt.children].forEach((c, i) => c.classList.toggle('spent', i >= n));
    this.ammo.classList.toggle('low', n <= 5 && !reloading);
    this.ammoNote.textContent = reloading ? T.fire.reloading : n === 0 ? T.fire.empty : '';
  }

  private setTip(n: string | null, x: number, y: number) {
    this.tip.classList.toggle('on', !!n);
    if (!n) return;
    this.tip.textContent = PART_NAMES[n] ?? n;
    const w = this.tip.offsetWidth;
    this.tip.style.transform = `translate(${Math.min(innerWidth - w - 8, x + 16)}px, ${Math.max(8, y - 34)}px)`;
  }

  toast(s: string) {
    this.toastBox.textContent = s;
    this.toastBox.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastBox.classList.remove('on'), 1900);
  }

  hideResult() { this.result.classList.remove('on'); }

  private showResult(r: BurstResult) {
    const { board, rings } = RANGE_CFG;
    const K = 300;
    const cx = (board.w / 2) * K, cy = (board.h / 2) * K * 0.8;
    const col = ['#b8321f', '#ece3cf', '#26282b', '#33363a', '#d8ceb8', '#cabfa6'];
    const map = `<svg viewBox="0 0 ${board.w * K} ${cy * 2}" role="img" aria-label="Карта попаданий"><rect width="100%" height="100%" fill="#d8ceb8"/>${rings.map(([q], i) => [q, i] as const).reverse().map(([q, i]) => `<circle cx="${cx}" cy="${cy}" r="${q * K}" fill="${col[i]}" stroke="#6b675c" stroke-width=".6"/>`).join('')}${r.points.map((p, i) => `<circle cx="${cx + p.x * K}" cy="${cy - p.y * K}" r="2.6" fill="${i === 0 ? '#ffb02e' : '#0a0a0a'}" stroke="#fff" stroke-width=".9"/>`).join('')}</svg>`;
    const row = (k: string, v: string) => `<dt>${k}</dt><dd>${v}</dd>`;
    this.result.innerHTML = `<h2>${r.distance === null ? T.fpv.none : `${T.fpv.results}, ${r.distance} ${T.fpv.m}`}</h2>${r.points.length ? map : ''}<dl>${row(T.fpv.shots, String(r.shots))}${row(T.fpv.hits, String(r.hits))}${row(T.fpv.accuracy, `${Math.round(r.accuracy * 100)} %`)}${row(T.fpv.group, r.group === null ? T.fpv.noGroup : `${r.group.toFixed(1).replace('.', ',')} ${T.fpv.cm}`)}${row(T.fpv.score, String(r.score))}</dl>`;
    this.result.classList.add('on');
    clearTimeout(this.resultTimer);
    this.resultTimer = window.setTimeout(() => this.hideResult(), 12000);
  }

  async photo() {
    const b = await this.app.photo();
    if (!b) return;
    const a = el('a', '', { href: URL.createObjectURL(b), download: `kustar-${this.app.state.skin}.png` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    this.toast(T.photoSaved);
  }

  /** Винтовка держится по центру свободной от панелей области. */
  insets() {
    const m = this.app.machine.mode;
    const phone = innerWidth <= 720;
    if (this.collapsed || m === 'fire' || m === 'fpv') { this.app.rig.setInsets({ top: 20, bottom: 20, left: 0, right: 0 }); return; }
    const dock = this.dock.offsetHeight + (phone ? 0 : 16);
    this.app.rig.setInsets({ top: phone ? 150 : 56, bottom: dock + (phone ? 130 : m === 'exploded' ? 44 : 0), left: phone || innerWidth < 1080 ? 0 : 70, right: phone || innerWidth < 1080 ? 0 : 236 });
    this.app.loop?.invalidate();
  }
}
