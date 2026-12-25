// The tables of Magicks, Items, Technicks and Loot in the Items tab: their columns, their groups and their order.
import { S, price, recipes, esc } from './store.js';
import { effect, mark } from './effects.js';
import { kindOf } from './icons.js';
import { moveFor, plainEffect, doingHtml, doingTip, doingWords, powerOf, chanceOf, rangeOf, areaOf, purpose, CHANCE, POTENCY, ELEMENT, RANGE, HEALING, STATUS, ATTACKS } from './moves.js';
import { soldOf, carriers, sellers, heldBy, missingLoot } from './bazaar.js';

const BAZAAR = 'Used in the Bazaar', MISSING = 'Still Missing for the Bazaar', OTHER = 'Other';
// shape: how wide the columns are, in style.css. types: the buttons above the list; parts: they are headings in it as well
export const TABLES = {
  use: { cols: ['pow', 'elem', 'does', 'chance', 'reach', 'price'], types: [HEALING, STATUS, ATTACKS, OTHER], parts: true, filter: 'Filter by Name or Effect' },
  magick: { who: true, cols: ['mp', 'pow', 'elem', 'does', 'chance', 'reach', 'price'], types: ['White Magick', 'Black Magick', 'Time Magick', 'Green Magick', 'Arcane Magick'], parts: true, filter: 'Filter by Name, Effect or Job' },
  technick: { who: true, cols: ['pow', 'elem', 'does', 'chance', 'reach', 'price'], types: [], filter: 'Filter by Name, Effect or Job' },
  spoils: { cols: ['sell', 'wares', 'sold', 'from'], types: [BAZAAR, MISSING], filter: 'Filter by Name or Enemy' },
};
const TITLES = {
  mp: ['MP', 'How much MP it uses.'], pow: ['Potency', POTENCY], elem: ['Element', ELEMENT],
  does: ['Effect', 'What it does. Hover over it to read the description of the game.'], chance: ['Chance', CHANCE], reach: ['Range', RANGE], price: ['Price', 'What it costs in a shop.'],
  sell: ['Sells For', 'What a shop pays for one.'], wares: ['Bazaar', 'How many goods in the Bazaar need it.'], sold: ['Sold', 'How many you have sold so far. Loot only counts for the Bazaar once it is sold.'], from: ['Where to Get It', 'The best way first: enemies you have met that have it, and merchants you know that sell it.'],
};
export const titleOf = k => TITLES[k];
const NUMBERS = ['mp', 'pow', 'chance', 'price', 'sell', 'wares', 'sold'];
export const isNumber = k => NUMBERS.includes(k);

export function typeOf(i, type) { // does it belong to that button?
  if (type === BAZAAR) return waresWith(i.id) > 0;
  if (type === MISSING) return missingLoot().has(i.id);
  return groupOf(i) === type;
}
export const groupOf = i => { const m = i.act == null && moveFor(i); return i.act != null ? `${kindOf(i)} Magick` : m ? purpose(m) : OTHER; };
export const inOrder = (a, b) => (a.place ?? 999) - (b.place ?? 999); // as in the menus of the game, where Fire, Fira and Firaga stand together

let goods = null, needed = new Map(); // loot -> how many goods in the Bazaar take it
function waresWith(id) {
  const now = S.seed.bazaar || S.G.bazaar;
  if (goods !== now) { goods = now; needed = new Map(); for (const r of recipes()) for (const [i] of r.needs) needed.set(i, (needed.get(i) || 0) + 1); }
  return needed.get(id) || 0;
}
const WAY = { drop: 'Drop', steal: 'Steal', poach: 'Poach' };
const from = id => [...carriers(id).map(f => [f.name, `${f.c}% ${WAY[f.way]}`]), ...sellers(id).map(s => [S.G.shops[s].name, 'Sells It'])];
const SPECIAL = { 2000: 'Teleports You Between Orange Crystals' }; // no move of its own

export function wordsOf(i) { // what the filter looks through
  return i.cat === 'Loot' ? from(i.id).map(x => x.join(' ')).join('\n') : (SPECIAL[i.id] || '') + '\n' + doingWords(i);
}
export function valueOf(i, k) { // to sort by
  const m = moveFor(i), n = v => v || -1;
  switch (k) {
    case 'mp': return n(m?.mp); case 'pow': return n(powerOf(m)); case 'chance': return n(m && chanceOf(m)); case 'price': return n(price(i));
    case 'elem': return m?.el ? m.el.join(' ') + String(powerOf(m)).padStart(5, '0') : ''; // of one element the weakest first
    case 'does': return m ? plainEffect(i) : SPECIAL[i.id] || '';
    case 'reach': return m ? rangeOf(m) + String(areaOf(m)).padStart(5, '0') : '';
    case 'sell': return n(i.sell); case 'wares': return n(waresWith(i.id)); case 'sold': return n(soldOf(i.id));
    case 'from': return from(i.id)[0]?.join(' ') || '';
  }
}
// the page of loot: the same rows for all of it
const LOOT = [['Sells For', 'sell', ' gil'], ['Bazaar', 'wares', ''], ['Sold', 'sold', ' So Far'], ['Price', 'price', ' gil']];
export const lootFacts = i => i.cat !== 'Loot' ? '' : `<dl class="effects">${LOOT.map(([n, k, unit]) => { const v = Math.max(0, valueOf(i, k)); return `<dt title="${esc(TITLES[k][1])}"${v ? '' : ' class="none"'}>${n}</dt><dd${v ? '' : ' class="none"'}>${!v ? 'None' : k === 'wares' ? `Part of ${v} Recipe${v > 1 ? 's' : ''}` : v.toLocaleString('en-US') + unit}</dd>`; }).join('')}</dl>`;
const NONE = '<i class="none">\u2013</i>', num = v => v.toLocaleString('en-US');
export function cell(i, k) {
  const m = moveFor(i), v = NUMBERS.includes(k) ? valueOf(i, k) : 0, put = (html, tip = '') => `<span class="d-${k}"${tip ? ` title="${esc(tip)}"` : ''}>${html || NONE}</span>`;
  switch (k) {
    case 'elem': return put((m?.el || []).map((x, n, l) => l.length > 1 ? mark(x, 20) : effect(x, null, 20)).join(''), (m?.el || []).join(' and '));
    case 'does': return `<span class="d-does" data-say="${i.id}" title="${esc(m ? doingTip(i) : '')}">${m ? doingHtml(i) : esc(SPECIAL[i.id] || '') || NONE}</span>`;
    case 'reach': return put(m && rangeOf(m) + (areaOf(m) ? ` <small>Size ${areaOf(m)}</small>` : ''), m && areaOf(m) ? `The one you choose, and everyone up to ${areaOf(m)} away from it. A sword reaches 10, a bow 100.` : '');
    case 'chance': return put(v > 0 && v + '%');
    case 'sell': return put(v > 0 && num(v) + ' gil');
    case 'from': {
      const l = from(i.id); if (!l.length) return put(heldBy(i.id).length ? '<i class="none">Not Met Yet</i>' : '', heldBy(i.id).length ? 'An enemy you have not met yet has it.' : '');
      return put(l.slice(0, 2).map(([n, w]) => `<span><b>${esc(n)}</b> ${esc(w)}</span>`).join('') + (l.length > 2 ? `<small>+${l.length - 2}</small>` : ''), l.map(x => x.join(', ')).join('\n'));
    }
    default: return put(v > 0 && num(v));
  }
}
