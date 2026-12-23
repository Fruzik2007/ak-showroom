// Проверка готовой сборки: dist раздаётся из подпапки, как на GitHub Pages, и открывается в настоящем Chrome с GPU.
// npm run build && node scripts/verify.mjs [--quick]
import { createServer } from 'node:http';
import { readFile, stat, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { open } from './shot.mjs';

const QUICK = process.argv.includes('--quick');
// Предел на весь запуск: без него зависшая страница держала проверку 49 минут.
setTimeout(() => { console.error('НЕТ Проверка не уложилась в 10 минут и остановлена'); process.exit(1); }, 600000).unref();
const SUB = '/any/sub/folder/';
const PORT = 4199;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
let served = 0;
const server = createServer(async (q, s) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (!p.startsWith(SUB)) { s.writeHead(404).end(); return; }
  const f = join('dist', normalize(p.slice(SUB.length)) || 'index.html');
  try {
    const file = (await stat(f)).isDirectory() ? join(f, 'index.html') : f;
    const b = await readFile(file);
    served += b.length;
    s.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(b);
  } catch { s.writeHead(404).end(); }
}).listen(PORT);

const base = `http://localhost:${PORT}${SUB}`;
const rows = [];
const check = (name, ok, note = '') => { rows.push({ name, ok, note }); console.log(`${ok ? 'ДА ' : 'НЕТ'} ${name}${note ? `: ${note}` : ''}`); };
const ready = (page) => page.waitForFunction(() => window.__showroom?.app?.loop, null, { timeout: 60000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  // --- загрузка обычной страницы, без отладки
  {
    served = 0;
    const { browser, page, problems } = await open({ size: [1920, 1080], url: base });
    await page.waitForFunction(() => !document.querySelector('#load'), null, { timeout: 60000 });
    await sleep(3500);
    check('Открывается из подпапки', await page.locator('.dock').isVisible());
    check('Первая загрузка до 15 МБ', served < 15e6, `${(served / 1e6).toFixed(2)} МБ без сжатия сервером`);
    check('Нет отладочных хуков в обычной сборке', await page.evaluate(() => !('__showroom' in window)));
    const share = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 480; c.height = 270; const x = c.getContext('2d'); x.scale(0.25, 0.25);
      for (const e of document.querySelectorAll('.dock, .modes, .tool, .info, .views')) { const b = e.getBoundingClientRect(); if (getComputedStyle(e).visibility !== 'hidden') x.fillRect(b.x, b.y, b.width, b.height); }
      const d = x.getImageData(0, 0, 480, 270).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) n++; return n / (480 * 270);
    });
    check('Интерфейс занимает не больше 10 % экрана 1920×1080', share <= 0.1, `${(share * 100).toFixed(1)} %`);
    // ЛКМ и пробел в студии не стреляют, первый вход в огонь предупреждает
    await page.mouse.click(960, 500); await page.keyboard.press('Space');
    check('ЛКМ и пробел в студии не стреляют', !(await page.evaluate(() => document.querySelector('#ui').classList.contains('armed'))));
    await page.getByRole('button', { name: 'Тест огня' }).click();
    check('Предупреждение перед первой стрельбой', await page.locator('dialog[open]').isVisible());
    await page.locator('dialog .btn').first().click();
    await sleep(1600);
    await page.mouse.move(700, 450); await page.mouse.down(); await sleep(1300); await page.mouse.up();
    const left = Number(await page.locator('.ammo b').textContent());
    check('ЛКМ в режиме огня стреляет', left < 24 && left > 15, `за 1,3 с осталось ${left} из 30`);
    check('Кнопка звука видна во время стрельбы', await page.locator('.tools .tool').nth(2).isVisible());
    // тир: захват мыши, прицеливание, стрельба, результат, возврат
    await page.keyboard.press('Escape'); await sleep(900);
    await page.getByRole('button', { name: 'От первого лица' }).click(); await sleep(2200);
    if (!(await page.evaluate(() => !!document.pointerLockElement))) { await page.locator('.gate .btn').click(); await sleep(400); }
    const lock = await page.evaluate(() => !!document.pointerLockElement && document.querySelector('.gate').hidden);
    check('Тир захватывает мышь', lock);
    await page.mouse.down({ button: 'right' }); await sleep(700);
    const aimed = await page.evaluate(() => document.querySelector('#ui').classList.contains('aim'));
    await page.mouse.down(); await sleep(420); await page.mouse.up(); await sleep(1500); await page.mouse.up({ button: 'right' });
    check('ПКМ прицеливается, после очереди виден результат', aimed && await page.locator('.result.on').isVisible(), (await page.locator('.result dl').innerText().catch(() => '')).replace(/\s+/g, ' '));
    await page.evaluate(() => document.exitPointerLock()); await sleep(1800); // так браузер отрабатывает Esc в тире
    check('Выход из захвата возвращает в студию', !(await page.evaluate(() => document.querySelector('#ui').classList.contains('fpv'))));
    // фото, клавиатура, свой скин
    const [png] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('p')]);
    const pic = await readFile(await png.path());
    check('Фото сохраняется в PNG', pic.readUInt32BE(0) === 0x89504e47 && pic.length > 2e5, `${png.suggestedFilename()}, ${pic.readUInt32BE(16)}×${pic.readUInt32BE(20)}`);
    await page.locator('.skin.own').click(); await page.locator('.editor .btn.main').click(); await sleep(1800);
    check('Свой скин попадает в ссылку', /skin=custom&custom=/.test(page.url()), new URL(page.url()).hash.slice(0, 90));
    await page.locator('.editor header button').click();
    await page.locator('.modes button').first().focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await sleep(900);
    check('Режимы переключаются с клавиатуры, фокус виден', await page.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return e.getAttribute('aria-pressed') === 'true' && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0; }));
    check('У всех кнопок есть подпись', await page.evaluate(() => [...document.querySelectorAll('button, input, select')].every((b) => b.getAttribute('aria-label') || b.textContent.trim() || (b.id && document.querySelector(`label[for="${b.id}"]`)))));
    await page.keyboard.press('Escape'); await sleep(900);
    await page.keyboard.press('m');
    check('Esc возвращает в студию', !(await page.evaluate(() => document.querySelector('#ui').classList.contains('armed'))));
    await page.reload(); await page.waitForFunction(() => !document.querySelector('#load'), null, { timeout: 60000 });
    check('Выключенный звук запоминается', await page.evaluate(() => document.querySelectorAll('.tools .tool')[2].getAttribute('aria-pressed') === 'false'));
    check('Консоль чистая, чужих запросов нет', problems.length === 0, [...new Set(problems)].slice(0, 3).join(' | ').slice(0, 600));
    await browser.close();
  }

  // --- всё остальное через отладочный хук
  const { browser, page, problems } = await open({ size: [1920, 1080], url: `${base}?debug=1&nointro&q=high` });
  await ready(page); await sleep(1200);
  await page.evaluate(() => { window.zz = (ms) => new Promise((r) => setTimeout(r, ms)); });
  console.log('Видеокарта:', await page.evaluate(() => { const g = __showroom.app.r.getContext(); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); }));

  // время GPU на кадр
  const gpu = await page.evaluate(async () => {
    const s = __showroom, a = s.app, gl = a.r.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!ext) return null;
    const orig = a.loop.render; let sink = null, live = [];
    a.loop.render = (dt) => {
      if (!sink) { orig(dt); return; }
      const q = gl.createQuery(); const t = performance.now(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); orig(dt); gl.endQuery(ext.TIME_ELAPSED_EXT); sink.cpu.push(performance.now() - t); live.push([q, sink]);
      live = live.filter(([p, k]) => { if (!gl.getQueryParameter(p, gl.QUERY_RESULT_AVAILABLE)) return true; if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) k.gpu.push(gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(p); return false; });
    };
    const out = {};
    const pc = (v, k) => [...v].sort((x, y) => x - y)[Math.floor(v.length * k)] ?? 0;
    const run = async (name, ms) => { sink = { gpu: [], cpu: [] }; const k = sink; let calls = 0, gap = 0, last = performance.now(); const t0 = last; while (performance.now() - t0 < ms) { await new Promise(requestAnimationFrame); const n = performance.now(); gap = Math.max(gap, n - last); last = n; calls = Math.max(calls, s.info().calls); } sink = null; out[name] = { gpu: +pc(k.gpu, .5).toFixed(2), gpu95: +pc(k.gpu, .95).toFixed(2), cpu95: +pc(k.cpu, .95).toFixed(2), calls, fps: Math.round(a.loop.fps), gap: +gap.toFixed(1) }; };
    s.attach('sight', 'att_sight_8x'); s.attach('muzzle', 'att_muzzle_brake'); s.attach('underbarrel', 'att_flashlight'); s.attach('laser', 'att_laser'); await zz(1500);
    await run('студия со всеми обвесами', 2500);
    s.mode('exploded'); await zz(2200); await run('взрыв-схема', 1800);
    s.mode('xray'); await zz(1800); await run('X-Ray', 1800);
    s.mode('fire'); await zz(1500); s.hold(true); await run('тест огня', 3500); s.hold(false);
    s.mode('fpv'); await zz(1800); s.ui.gate.hidden = true; await run('тир от бедра', 1800);
    a.fpv.lookAt(2); a.fpv.aiming = true; await zz(1200); s.hold(true); await run('тир, 8x, стрельба', 2500); s.hold(false); a.fpv.aiming = false;
    s.mode('studio'); await zz(1500); a.loop.render = orig;
    return out;
  });
  if (gpu) { console.table(gpu); const w = Math.max(...Object.values(gpu).map((g) => g.gpu95)); check('Кадр GPU 1920×1080, высокое качество', w <= 16.6, `худший 95-й процентиль ${w} мс на этой видеокарте`); check('Не больше 150 вызовов отрисовки в студии', gpu['студия со всеми обвесами'].calls <= 150, String(gpu['студия со всеми обвесами'].calls)); }

  // память после 30 смен скина с волной
  const mem = await page.evaluate(async () => {
    const s = __showroom; const ids = s.SKINS.map((k) => k.id);
    for (let i = 0; i < 4; i++) { await s.wave(ids[i]); await zz(700); }
    const a = s.info();
    for (let i = 0; i < 30; i++) { await s.wave(ids[(i * 7 + 4) % ids.length]); await zz(i % 3 ? 120 : 760); } // часть смен прерывает волну
    await zz(1200); const b = s.info();
    return { a: [a.textures, a.geometries, a.programs], b: [b.textures, b.geometries, b.programs], n: ids.length };
  });
  check('20 скинов', mem.n === 20, String(mem.n));
  check('Видеопамять стабильна после 30 смен скина', mem.b[0] <= mem.a[0] && mem.b[1] <= mem.a[1], `текстуры ${mem.a[0]} → ${mem.b[0]}, геометрии ${mem.a[1]} → ${mem.b[1]}, программы ${mem.a[2]} → ${mem.b[2]}`);

  // каждый скин: износ, взрыв-схема, X-Ray, огонь, тир
  const each = await page.evaluate(async (quick) => {
    const s = __showroom, a = s.app, bad = [], gl = a.r.getContext();
    const settle = async (f, ms = 4000) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await new Promise(requestAnimationFrame); return f(); };
    const frame = () => new Promise(requestAnimationFrame);
    // средняя яркость и нечисловые пиксели кадра сразу после отрисовки
    const look = async () => { await frame(); a.loop.render(0.016); const w = 96, h = 54, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight; let sum = 0; const p = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (let i = 0; i < 60; i++) { gl.readPixels(Math.floor(W * (.25 + .5 * ((i * 37) % w) / w)), Math.floor(H * (.42 + .22 * ((i * 23) % h) / h)), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); sum += p[0] + p[1] + p[2]; } return sum / 60 / 3; };
    const list = quick ? s.SKINS.slice(0, 3) : s.SKINS;
    const lum = {};
    for (const k of list) {
      await s.skin(k.id); s.wear(1); lum[k.id] = +(await look()).toFixed(0); s.wear(0);
      if (lum[k.id] < 6) bad.push(`${k.id}: тёмный кадр ${lum[k.id]}`);
      s.mode('exploded'); if (!(await settle(() => a.weapon.explode > 0.97))) bad.push(`${k.id}: взрыв-схема`);
      s.mode('xray'); if (!(await settle(() => a.weapon.xrayT > 0.97 && a.weapon.explode < 0.03))) bad.push(`${k.id}: X-Ray`);
      s.mode('fire'); await settle(() => a.fire.armed && a.weapon.xrayT < 0.03); const n = a.fire.total; s.hold(true); await zz(500); s.hold(false); if (a.fire.total - n < 2) bad.push(`${k.id}: огонь ${a.fire.total - n}`);
      s.mode('fpv'); if (!(await settle(() => a.world === 'range'))) bad.push(`${k.id}: тир`); s.ui.gate.hidden = true; await settle(() => a.fire.armed); await zz(250); const m = a.fire.total; s.hold(true); await zz(500); s.hold(false); if (a.fire.total - m < 2) bad.push(`${k.id}: огонь в тире ${a.fire.total - m}`);
      s.mode('studio'); if (!(await settle(() => a.world === 'studio' && a.weapon.explode < 0.01 && a.weapon.xrayT < 0.01))) bad.push(`${k.id}: возврат в студию`); await zz(900); // затемнение между мирами
      const e = gl.getError(); if (e) bad.push(`${k.id}: GL ${e}`);
    }
    return { bad, lum };
  }, QUICK);
  console.log('Средняя яркость кадра по скинам:', JSON.stringify(each.lum));
  check('Каждый скин: износ, взрыв-схема, X-Ray, огонь, тир', each.bad.length === 0, each.bad.join('; '));

  // все 192 сочетания прикладов и обвесов, скин меняется по кругу
  const combos = await page.evaluate(async () => {
    const s = __showroom, a = s.app, bad = []; let n = 0, calls = 0;
    const S = [null, 'att_sight_holo', 'att_sight_home', 'att_sight_8x'].map((x) => x), M = [null, 'att_muzzle_brake', 'att_muzzle_supp', 'att_muzzle_home'];
    const real = [...a.weapon.mounted.keys()];
    const sights = [null, ...real.filter((x) => x.includes('sight'))], muz = [null, ...real.filter((x) => x.includes('muzzle'))];
    for (const st of ['stock_wood', 'stock_shovel', 'stock_tactical']) for (const si of sights) for (const mu of muz) for (const fl of [null, 'att_flashlight']) for (const la of [null, 'att_laser']) {
      if (n % 10 === 0) await s.skin(s.SKINS[(n / 10) % 20].id);
      s.stock(st); s.attach('sight', si); s.attach('muzzle', mu); s.attach('underbarrel', fl); s.attach('laser', la);
      for (let i = 0; i < 60; i++) a.loop.update(1 / 30);
      a.loop.render(0.016); calls = Math.max(calls, s.info().calls);
      const want = [si, mu, fl, la].filter(Boolean).sort().join(); const got = real.filter((x) => a.weapon.mounted.get(x).node.visible).sort().join();
      if (want !== got) bad.push(`${st} ${want} → ${got}`);
      if (++n % 24 === 0) await new Promise(requestAnimationFrame);
    }
    s.stock('stock_wood'); for (const k of ['sight', 'muzzle', 'underbarrel', 'laser']) s.attach(k, null);
    return { n, bad: bad.slice(0, 5), calls };
  });
  check('Любые сочетания прикладов и обвесов', combos.bad.length === 0, `${combos.n} сочетаний, не больше ${combos.calls} вызовов${combos.bad.length ? '; ' + combos.bad.join('; ') : ''}`);

  // прерывание переходов
  const chaos = await page.evaluate(async () => {
    const s = __showroom, a = s.app; const m = ['exploded', 'xray', 'fire', 'fpv', 'studio'];
    for (let i = 0; i < 40; i++) { s.mode(m[(i * 3 + (i >> 2)) % 5]); if (i % 4 === 0) s.hold(true); await zz(40 + (i * 53) % 260); s.hold(false); }
    s.mode('studio'); await zz(3000);
    const w = a.weapon; let off = 0; for (const p of w.parts.values()) if (p.node.visible) off = Math.max(off, p.node.position.distanceTo(p.rest));
    return { mode: a.machine.mode, world: a.world, explode: w.explode, xray: w.xrayT, bolt: w.bolt, mag: w.mag, off, body: w.body.position.length() };
  });
  check('Прерванные переходы возвращают исходное состояние', chaos.mode === 'studio' && chaos.world === 'studio' && chaos.explode < 0.005 && chaos.xray < 0.005 && chaos.bolt < 0.01 && chaos.mag < 0.01 && chaos.off < 1e-4, JSON.stringify(chaos));

  // темп стрельбы и минута огня с перезарядками
  const fire = await page.evaluate(async (sec) => {
    const s = __showroom, a = s.app; s.mode('fire'); await zz(1800); a.fire.reset();
    const t = []; const orig = a.fx.flash.bind(a.fx); a.fx.flash = (...q) => { t.push(performance.now()); return orig(...q); };
    const m0 = s.info(), h0 = performance.memory?.usedJSHeapSize ?? 0; let gap = 0, last = performance.now(), mags = 0; const start = last; s.hold(true);
    while (performance.now() - start < sec * 1000) { await new Promise(requestAnimationFrame); const n = performance.now(); gap = Math.max(gap, n - last); last = n; if (a.fire.ammo === 0 && !a.fire.reloading) { s.hold(false); a.fire.reload(); mags++; await zz(60); while (a.fire.ammo === 0) await new Promise(requestAnimationFrame); await zz(200); last = performance.now(); s.hold(true); } }
    s.hold(false); a.fx.flash = orig; const m1 = s.info(); const h1 = performance.memory?.usedJSHeapSize ?? 0; s.mode('studio');
    const b = t.slice(0, 30); return { rpm: 60000 * (b.length - 1) / (b[b.length - 1] - b[0]), shots: t.length, mags, gap, geo: [m0.geometries, m1.geometries], tex: [m0.textures, m1.textures], heap: (h1 - h0) / 1e6 };
  }, QUICK ? 10 : 60);
  check('Темп 450 выстрелов в минуту', Math.abs(fire.rpm - 450) < 8, `${fire.rpm.toFixed(1)}`);
  check('Минута непрерывной стрельбы', fire.gap < 60 && fire.geo[0] === fire.geo[1] && fire.tex[1] <= fire.tex[0] + 2, `${fire.shots} выстрелов, ${fire.mags} перезарядок, самый долгий кадр ${fire.gap.toFixed(1)} мс, куча ${fire.heap.toFixed(1)} МБ`);

  // звук: пик очереди в обоих помещениях
  const snd = await page.evaluate(async () => { const o = {}; for (const w of ['studio', 'range']) for (const k of ['plain', 'brake', 'supp', 'home']) o[`${k}/${w}`] = await __showroom.AudioEngine.measure(k, w, 30); return o; });
  console.table(snd);
  check('Звук не клиппует', Object.values(snd).every((x) => x.peak < 0.99 && x.bad === 0), `наибольший пик ${Math.max(...Object.values(snd).map((x) => x.peak)).toFixed(3)}`);
  check('С глушителем заметно тише', snd['supp/range'].rms < snd['plain/range'].rms * 0.6, `${snd['supp/range'].rms.toFixed(3)} против ${snd['plain/range'].rms.toFixed(3)}`);

  // ссылка восстанавливает сборку
  await page.evaluate(async () => { const s = __showroom; s.skin(s.SKINS[7].id); s.wear(0.4); s.attach('sight', 'att_sight_holo'); s.stock('stock_shovel'); s.app.setAttachment('laser', 'att_laser'); await zz(500); });
  const url = page.url(); await page.goto('about:blank'); await page.goto(url); await ready(page); await sleep(500);
  const back = await page.evaluate(() => { const a = __showroom.app; return [a.state.skin === __showroom.SKINS[7].id, Math.abs(a.state.wear - .4) < .01, a.weapon.slots.sight === 'att_sight_holo', a.weapon.slots.laser === 'att_laser', a.weapon.stock === 'stock_shovel']; });
  check('Ссылка восстанавливает сборку', back.every(Boolean), new URL(url).hash);
  check('Консоль чистая за всю проверку', problems.length === 0, [...new Set(problems)].slice(0, 3).join(' | ').slice(0, 900));
  await browser.close();

  // телефон
  {
    const { browser: b, page: p, problems: q } = await open({ size: [390, 844], mobile: true, dpr: 2, url: `${base}?debug=1&nointro` });
    await ready(p); await sleep(1500);
    await p.evaluate(() => document.querySelector('#debug')?.remove());
    await mkdir('previews', { recursive: true });
    await p.screenshot({ path: 'previews/mobile.jpg', type: 'jpeg', quality: 88 });
    const before = await p.evaluate(() => __showroom.app.rig.angles.theta);
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', 200, 400); for (let i = 1; i <= 12; i++) { await touch('touchMove', 200 + i * 9, 400); await sleep(16); } await touch('touchEnd');
    await sleep(500);
    const after = await p.evaluate(() => __showroom.app.rig.angles.theta);
    check('Телефон: пальцем вращается', Math.abs(after - before) > 0.2, `${before.toFixed(2)} → ${after.toFixed(2)}`);
    await p.locator('.skin').nth(2).tap(); await sleep(1500);
    check('Телефон: скин меняется', await p.evaluate(() => __showroom.app.state.skin === __showroom.SKINS[2].id));
    const wide = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    check('Телефон: нет горизонтальной прокрутки, консоль чистая', wide && q.length === 0, [...new Set(q)].slice(0, 2).join(' | ').slice(0, 400));
    await p.evaluate(() => __showroom.mode('fire')); await sleep(1800);
    await p.screenshot({ path: 'previews/mobile_fire.jpg', type: 'jpeg', quality: 88 });
    check('Телефон: есть кнопка огня', await p.locator('.trigger').isVisible());
    await b.close();
  }
  await writeFile('previews/verify.json', JSON.stringify({ date: new Date().toISOString(), rows, gpu }, null, 1));
} catch (e) { console.error(e); process.exitCode = 1; }
server.close();
const bad = rows.filter((r) => !r.ok);
console.log(`\nИтог: ${rows.length - bad.length} из ${rows.length}`);
if (bad.length) process.exitCode = 1;
