import './ui/styles.css';
import { App } from './app';
import { T } from './config/strings';
import { installDebug } from './ui/debug';
import { UI } from './ui/ui';

async function boot() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  const load = document.querySelector<HTMLElement>('#load')!;
  const note = load.querySelector('span')!;
  canvas.setAttribute('aria-label', T.canvasLabel);
  if (!document.createElement('canvas').getContext('webgl2')) { note.textContent = T.webgl; return; }
  const app = new App(canvas);
  try {
    // графике скинов нужны шрифты до первого рисунка на холсте
    await Promise.allSettled(['800 40px "Sofia Sans Extra Condensed Variable"', '400 16px "Golos Text Variable"', '400 40px "Rubik Wet Paint"'].map((f) => document.fonts.load(f, 'Кустарь 47')));
    await app.boot((k, stage) => {
      load.style.setProperty('--k', String(stage === 'model' ? k * 0.94 : 0.97));
      note.textContent = stage === 'model' ? `${T.loading.model}, ${Math.round(k * 100)} %` : T.loading.shaders;
    });
  } catch (e) {
    console.error(e);
    note.textContent = T.loadError;
    return;
  }
  load.style.setProperty('--k', '1');
  note.textContent = T.loading.ready;
  const ui = new UI(app);
  const params = new URLSearchParams(location.search);
  const debug = params.get('debug') === '1';
  if (debug || import.meta.env.DEV) installDebug(app, ui, debug);
  app.start(params.has('nointro'));
  load.classList.add('done');
  setTimeout(() => load.remove(), 900);
}
void boot();
