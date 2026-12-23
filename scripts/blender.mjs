// Поиск Blender и запуск его в фоне. Путь кэшируется в .env.local (BLENDER_PATH).
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';

const ENV = '.env.local';

function fromEnv() {
  if (process.env.BLENDER_PATH && existsSync(process.env.BLENDER_PATH)) return process.env.BLENDER_PATH;
  if (!existsSync(ENV)) return null;
  const m = readFileSync(ENV, 'utf8').match(/^BLENDER_PATH=(.+)$/m);
  return m && existsSync(m[1].trim()) ? m[1].trim() : null;
}

function fromPath() {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8' });
  const p = r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : '';
  return p && existsSync(p) ? p : null;
}

function fromKnownPlaces() {
  const out = [];
  const pf = 'C:\\Program Files\\Blender Foundation';
  if (existsSync(pf)) for (const d of readdirSync(pf).sort().reverse()) out.push(join(pf, d, 'blender.exe'));
  const libs = ['C:\\Program Files (x86)\\Steam'];
  const vdf = 'C:\\Program Files (x86)\\Steam\\steamapps\\libraryfolders.vdf';
  if (existsSync(vdf)) for (const m of readFileSync(vdf, 'utf8').matchAll(/"path"\s+"([^"]+)"/g)) libs.push(m[1].replace(/\\\\/g, '\\'));
  for (const l of libs) out.push(join(l, 'steamapps', 'common', 'Blender', 'blender.exe'));
  out.push('/Applications/Blender.app/Contents/MacOS/Blender', '/usr/bin/blender', '/snap/bin/blender');
  return out.find((p) => existsSync(p)) ?? null;
}

export function findBlender() {
  const cached = fromEnv();
  if (cached) return cached;
  const found = fromPath() ?? fromKnownPlaces();
  if (!found) throw new Error('Blender не найден. Укажите BLENDER_PATH в .env.local');
  const rest = existsSync(ENV) ? readFileSync(ENV, 'utf8').replace(/^BLENDER_PATH=.*\r?\n?/m, '') : '';
  writeFileSync(ENV, `${rest}BLENDER_PATH=${found}\n`);
  return found;
}

export function runBlender(script, args = []) {
  const argv = ['--background', '--factory-startup', '--python-exit-code', '1', '--python', script, '--', ...args];
  return new Promise((res, rej) => {
    const p = spawn(findBlender(), argv, { stdio: ['ignore', 'pipe', 'inherit'] });
    let buf = '';
    p.stdout.on('data', (d) => {
      buf += d;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const l of lines) if (l.startsWith('[k]') || /Error|Traceback|^\s+File|line \d+/.test(l)) console.log(l);
    });
    p.on('close', (c) => (c === 0 ? res() : rej(new Error(`Blender завершился с кодом ${c}`))));
  });
}

if (process.argv[1]?.endsWith('blender.mjs')) {
  const [script, ...args] = process.argv.slice(2);
  if (!script) console.log(findBlender());
  else runBlender(script, args).catch((e) => { console.error(e.message); process.exit(1); });
}
