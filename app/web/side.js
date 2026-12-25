// The small box at the edge of the details page: who can use an item, or the everyday goods of a shop. It folds away, and Options can turn it off.
// In the tabs without the map, and in a narrow window, the same stands inside the page instead (.inpage in style.css). The small (?) live here, too.
import { setting, esc } from './store.js';
import { isOn } from './switches.js';
import { said } from './edits.js';

const box = document.getElementById('side');
export const sideOn = what => isOn(what === 'who' ? 'sidewho' : 'sidegoods');
let last = '';
// with the page on the left, the box stands above the Map Settings: how much of the height is left for those
const room = () => { const a = box.getBoundingClientRect(), m = box.parentNode.getBoundingClientRect(); document.body.style.setProperty('--room', a.height && m.height ? (m.bottom - a.bottom) / (parseFloat(getComputedStyle(box).zoom) || 1) + 'px' : '100vh'); };
new ResizeObserver(room).observe(box); new ResizeObserver(room).observe(box.parentNode);
export const renderSide = part => { draw(part); keep(); };
function draw(part) { // { what: 'who' | 'goods', key: what it is about, title, help: its (?), body }, or nothing
  const on = !!part?.body && sideOn(part.what), key = on && 'foldSide' + part.what, folded = on && setting(key, false);
  document.body.dataset.side = !on ? '' : folded ? 'shut' : 'open';
  box.hidden = !on; if (!on) { last = ''; return; }
  // the whole bar folds it, and it stays where it is: the button lies under everything else in the bar
  const html = `<div class="bar"><button class="fold" data-act="fold:${key}" aria-expanded="${!folded}" aria-label="${esc(part.title)}" title="${folded ? 'Click to Open' : 'Click to Fold'}"></button><b>${esc(part.title)}</b>${part.help || ''}<i></i></div>${folded ? '' : `<div class="in">${part.body}</div>`}`;
  if (html === box.dataset.html) return;
  const old = box.querySelector('.in')?.scrollTop || 0;
  box.innerHTML = box.dataset.html = html;
  if (part.key === last && box.querySelector('.in')) box.querySelector('.in').scrollTop = old;
  last = part.key;
}

// ---------------------------------------------------------------- a small (?) that explains something when one points at it or clicks it
const HELP = {};
export const explain = (name, draw) => { HELP[name] = draw; }; // longer ones, with the words in gold: drawn when somebody asks
const mark = (data, label) => isOn('hintmarks') ? `<button type="button" class="q" ${data} aria-label="${esc(label)}">?</button>` : '';
export const hint = text => mark(`data-q="${esc(text)}"`, text);
export const hintOf = (name, label, about = '') => mark(`data-help="${esc(`${name}:${about}`)}"`, label);
// every sentence begins on a line of its own; an empty line in the text leaves a gap
const inLines = text => text.split('\n\n').map(part => `<div>${part.replace(/([.!?])\s+(?=[A-Z("\u201c])/g, '$1\n').split('\n').map(s => `<p>${esc(s)}</p>`).join('')}</div>`).join('');
let tip = null, by = null, leaving = 0;
const hide = () => { clearTimeout(leaving); tip?.remove(); tip = by = null; };
function show(q) {
  hide(); by = q; tip = document.createElement('div');
  const [name, about] = (q.dataset.help || '').split(':');
  tip.className = `pop qtip${name ? ' wide' : ''}`; tip.innerHTML = name ? HELP[name]?.(about) || '' : inLines(said(q.dataset.q));
  (q.closest('dialog') || document.body).append(tip);
  const r = q.getBoundingClientRect(), t = tip.getBoundingClientRect(), z = t.width / tip.offsetWidth || 1, below = r.bottom + 6 + t.height <= innerHeight - 6, above = r.top - 6 - t.height >= 6;
  // a long one stands next to the page, and one of the small box next to that box, so that they do not cover what they explain
  const box = q.closest(name ? '#panel, #side' : '#side')?.getBoundingClientRect(), left = box && box.left - t.width - 6, right = box && box.right + 6;
  const next = box && (box.left + box.right < innerWidth ? [right, left] : [left, right]).find(x => x >= 6 && x + t.width <= innerWidth - 6);
  const beside = next ?? (below || above ? null : r.left > innerWidth - r.right ? r.left - t.width - 10 : r.right + 10);
  tip.style.left = Math.max(8, Math.min(beside ?? r.left + r.width / 2 - t.width / 2, innerWidth - t.width - 8)) / z + 'px';
  tip.style.top = (beside != null ? Math.max(6, Math.min(name ? r.bottom + 60 - t.height : r.top - 10, innerHeight - t.height - 6)) : below ? r.bottom + 6 : r.top - t.height - 6) / z + 'px';
}
function keep() { // the page was drawn anew: an open explanation stays if its mark is still there
  if (!by || by.isConnected) return;
  const same = [...document.querySelectorAll('.q')].find(q => q.dataset.q === by.dataset.q && q.dataset.help === by.dataset.help);
  if (same) by = same; else hide();
}
function point(e) {
  const q = e.target.closest?.('.q'); clearTimeout(leaving);
  if (q) { if (by !== q) show(q); } else if (tip && !tip.contains(e.target)) { if (tip.classList.contains('wide')) leaving = setTimeout(hide, 200); else hide(); } // time to reach a long one, to scroll in it
}
for (const what of ['pointerover', 'focusin']) document.addEventListener(what, point);
document.addEventListener('click', e => { const q = e.target.closest?.('.q'); if (q) { e.preventDefault(); e.stopPropagation(); show(q); } }, true);
document.addEventListener('scroll', e => { if (!tip?.contains(e.target)) hide(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
