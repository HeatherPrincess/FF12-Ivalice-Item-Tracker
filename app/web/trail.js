// The pages one has opened, to go back and forth between them like in a browser. main.js keeps it, the page shows the arrows.
export const trail = { list: [], at: -1 };
export const trailNow = () => trail.list[trail.at];
const ARROWS = [[-1, '\u2190', 'Back (also the back button of your mouse, or Alt and the left arrow key)'], [1, '\u2192', 'Forward (also the forward button of your mouse, or Alt and the right arrow key)']];
export const arrows = () => `<span class="arrows">${ARROWS.map(([n, sign, text]) => `<button data-step="${n}" aria-label="${n < 0 ? 'Back' : 'Forward'}" title="${text}" ${trail.list[trail.at + n] ? '' : 'disabled'}>${sign}</button>`).join('')}</span>`;
export const freshArrows = root => root.querySelectorAll('[data-step]').forEach(b => { b.disabled = !trail.list[trail.at + +b.dataset.step]; });
