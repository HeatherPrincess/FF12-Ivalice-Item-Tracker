// Lines of gear and magicks that never get longer than they must: the name, the pictures and the price stand in the upper line,
// the numbers and the faces of the party below it. What finds no room next to the faces moves up beside the name.
import { esc } from './store.js';

const pen = document.createElement('canvas').getContext('2d'), known = new Map();
function wide(text, size, weight = 400) { // how much room a text takes, in the units of the style sheet
  const key = `${weight} ${size} ${text}`;
  if (!known.has(key)) { pen.font = `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`; known.set(key, pen.measureText(text).width); }
  return known.get(key);
}
const FACES = 112, PICTURE = 23, GAP = 7;
export const ROOM = 272, NARROW = 240; // the details page and the small box next to it
function widthOf(e) {
  if (e.matches('.mk')) return PICTURE;
  const small = e.querySelector('small')?.textContent || '', text = e.textContent.replace(small, '').replaceAll('\u00a0', ' ');
  return wide(small, 12) + (small ? 5 : 0) + wide(text, 13.5, e.matches('.num') ? 600 : 400) + e.querySelectorAll('.fx-pic').length * 21 + GAP;
}
const sum = l => l.reduce((n, x) => n + x, 0);
function lift(w, below, above) { // which ones move up so that both lines are enough: as few as possible, and the last ones first
  const n = w.length, all = sum(w); let best = null, least = Infinity;
  if (all <= below + GAP) return 0;
  for (let m = 1; m < 1 << Math.min(n, 10); m++) { // a set of them as bits
    const up = sum(w.filter((_, i) => m >> i & 1)); if (up > above || all - up > below + GAP) continue;
    const cost = w.reduce((c, _, i) => c + (m >> i & 1 ? 100 + n - i : 0), 0); if (cost < least) { least = cost; best = m; }
  }
  return best;
}
export function twoLines(name, html, { faces = '', end = '', has = false, room = ROOM }) { // html: the short form from effects.js or moves.js; end: the price, or how many one has
  const box = document.createElement('template'); box.innerHTML = html;
  const all = [...box.content.children], alone = !faces && sum(all.map(widthOf)) <= room, is = e => !alone && e.matches('.mk'); // without faces there is room for everything in one line
  const pics = all.filter(is), rest = all.filter(e => !is(e)), beside = room - (faces ? FACES : 0), low = [], up = [];
  let above = room - wide(name, 16) - 8 - (end ? wide(end, has ? 14 : 16) + 8 : 0) - pics.length * PICTURE;
  while (above < 0 && pics.length) { low.unshift(pics.pop()); above += PICTURE; }
  const w = rest.map(widthOf), below = beside - low.length * PICTURE;
  if (w.some((x, i) => x > beside && rest[i].matches('.deed'))) { // whole sentences: they flow around the faces, so the numbers make room for them
    rest.forEach((e, i) => { if (e.matches('.num') && w[i] <= above) { up.push(e); above -= w[i]; } else { if (e.matches('.deed')) e.classList.add('long'); low.push(e); } });
  } else {
    let m = lift(w, below, above); if (m == null) { m = 0; for (let i = w.length - 1; i >= 0; i--) if (w[i] <= above) { m |= 1 << i; above -= w[i]; } } // it takes a third line: at least a short one
    rest.forEach((e, i) => (m >> i & 1 ? up : low).push(e));
  }
  const out = l => l.map(e => e.outerHTML).join(' ');
  return `<span class="up"><span class="nm">${esc(name)}</span><span class="more">${out(up)}${out(pics)}</span>${end ? `<em${has ? ' class="has"' : ''}>${esc(end)}</em>` : ''}</span>${faces || low.length ? `<span class="low">${faces}${out(low)}</span>` : ''}`;
}
