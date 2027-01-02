import './ui/style.css';
import { Game } from './app/Game';
import { $ } from './ui/UI';

const fail = (e: unknown) => { console.error(e); document.body.dataset.mode = 'failed'; $('failText').textContent = 'The browser could not start 3D graphics. Turn on hardware acceleration in its settings, or try a current version of Chrome, Edge or Firefox.'; };
try { const g = new Game($<HTMLCanvasElement>('view')); if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __chrono: Game }).__chrono = g; g.load().catch(fail); } catch (e) { fail(e); }
