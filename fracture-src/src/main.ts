import '@fontsource/cinzel/500.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import './ui/style.css';
import { Game } from './app/Game';
import { $ } from './ui/UI';

const stop = (why: string) => { $('failText').textContent = why; document.body.dataset.mode = 'failed'; };
$('arcade').hidden = import.meta.env.DEV;
const canvas = $<HTMLCanvasElement>('view');
if (!document.createElement('canvas').getContext('webgl2')) stop('This browser has no WebGL 2, which the game needs to draw. A current version of Chrome or Firefox on a computer with graphics acceleration turned on will run it.');
else {
  try {
    const game = new Game(canvas); if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __fracture: Game }).__fracture = game;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop('The graphics card stopped responding. Reload the page to carry on; your progress is saved.'); });
    game.load().catch(e => { console.error(e); stop('Part of the temple did not arrive. Check your connection and reload the page.'); });
  } catch (e) { console.error(e); stop('The graphics could not be started. Close other heavy tabs, then reload the page.'); }
}
