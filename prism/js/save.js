// What is remembered between visits. If the browser refuses storage, the game still works and simply forgets.
const KEY = 'prism-save';
export function loadSave() { let d; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked */ } return d && d.v === 1 && Array.isArray(d.levels) ? d : { v: 1, levels: [], muted: false }; }
export function keep(save) { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* blocked or full */ } }
/** The first level is open. Each other one opens once the level before it is solved, or its solution has been watched. */
export const unlocked = (save, i) => i === 0 || !!(save.levels[i - 1]?.done || save.levels[i - 1]?.seen);
