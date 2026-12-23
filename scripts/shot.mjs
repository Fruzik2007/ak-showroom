// Скриншоты через установленный Chrome с включённым GPU.
// node scripts/shot.mjs <имя> [--url ...] [--size 1600x900] [--eval "js"] [--wait мс] [--mobile] [--ready]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

export async function open({ size = [1600, 900], mobile = false, url = 'http://localhost:5173/', headed = false, dpr = 1, args = [] } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: !headed, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...args] });
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}\n${e.stack ?? ''}`));
  page.on('request', (q) => { const h = new URL(q.url()); if (!['localhost', '127.0.0.1'].includes(h.hostname) && !['data:', 'blob:'].includes(h.protocol)) problems.push(`чужой домен: ${q.url()}`); });
  await page.goto(url);
  return { browser, page, problems };
}

if (process.argv[1]?.endsWith('shot.mjs')) {
  const a = process.argv.slice(2);
  const opt = (n, d) => { const i = a.indexOf(`--${n}`); return i < 0 ? d : a[i + 1]; };
  const { browser, page, problems } = await open({ size: opt('size', '1600x900').split('x').map(Number), mobile: a.includes('--mobile'), url: opt('url', undefined), dpr: Number(opt('dpr', 1)) });
  try {
    await page.waitForFunction(() => window.__showroom?.app?.loop, null, { timeout: 60000 });
    await page.waitForTimeout(Number(opt('pre', 500)));
    const js = opt('eval', '');
    if (js) console.log(JSON.stringify(await page.evaluate(js)));
    await page.waitForTimeout(Number(opt('wait', 700)));
    mkdirSync('previews', { recursive: true });
    await page.screenshot({ path: `previews/${a[0]}.jpg`, type: 'jpeg', quality: 90 });
  } catch (e) { console.log('FAIL', e.message); }
  for (const p of problems.slice(0, 12)) console.log(p.slice(0, 1800));
  await browser.close();
}
