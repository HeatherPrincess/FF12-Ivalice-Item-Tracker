// The Items view: kinds on the left, items in the middle (details open in the panel).
import { S, BARE, had, countNow, seen, itemStats, statsAreReal, statsKnown, licenses, randomized, esc } from './store.js';
import { icon } from './icons.js';
import { showing } from './panel.js';
import { roomFor, faces, usable, users, letters, jobWords } from './party.js';
import { helpOf, moveLine } from './moves.js';
import * as gear from './effects.js';
import * as deeds from './tables.js';
import { tick, refreshTicks } from './switches.js';

const CATS = [['Key Items', i => i.cat === 'Key'], ['Weapons', i => i.cat === 'Weapon'], ['Armor', i => i.cat === 'Armor'], ['Accessories', i => i.cat === 'Accessory'], ['Items', i => i.cat === 'Item'],
  ['Magicks', i => i.cat === 'Ability' && i.id[0] === '3'], ['Technicks', i => i.cat === 'Ability' && i.id[0] === '4'], ['Loot', i => i.cat === 'Loot'], ['Espers', i => i.cat === 'Esper'], ['Maps', i => i.cat === 'Map']];
const SHAPES = ['', 'weapon', 'armor', 'accessory', 'use', 'magick', 'technick', 'spoils']; // the kinds that are shown as a table
const STATES = [['', 'All'], ['found', 'Found'], ['missing', 'Not Found Yet'], ['noted', 'With a Note']];
const noteOf = i => S.P.notes[i.id]?.trim() || '';
let cat = 0, words = '', state = '';
const PAIRS = ['Shield', 'Light Helm', 'Light Armor', 'Heavy Helm', 'Heavy Armor', 'Mystic Helm', 'Mystic Armor'], rank = i => PAIRS.indexOf(itemStats(i)?.type); // armor: what belongs together stands together
const only = {}, sorted = {}; // category -> the one type to show, such as Katana, and [the column it is sorted by, the largest first?]. Without one it is the order of the game
const cats = document.getElementById('cats'), head = document.getElementById('list-head'), ul = document.getElementById('list');

const known = i => statsKnown(i.id) || !statsAreReal();
const passives = i => known(i) && statsAreReal() ? gear.traits(itemStats(i)) : [];
const table = () => deeds.TABLES[SHAPES[cat]]; // for everything that is no gear
export function renderItems() {
  if (!S.P) return;
  const count = k => Object.values(S.G.items).filter(i => CATS[k][1](i) && seen(i.id)).length;
  cats.innerHTML = CATS.map(([n], k) => `<button data-cat="${k}" ${k === cat ? 'aria-current="true"' : ''}><span>${n}</span><b>${count(k)}</b></button>`).join('');
  const all = Object.values(S.G.items).filter(CATS[cat][1]), worn = cat > 0 && cat < 4, T = table(), [by, down] = sorted[cat] || ['', false];
  if (cat === 2) all.sort((a, b) => rank(a) - rank(b));
  if (T) all.sort(deeds.inOrder);
  const w = words.toLowerCase().split(/\s+/).filter(Boolean), type = only[cat];
  const types = T ? T.types.map(t => [t, T.parts && all.find(i => deeds.typeOf(i, t))]) : cat === 1 || cat === 2 ? [...new Map(all.map(i => [itemStats(i)?.type, i])).entries()].filter(x => x[0]).sort((a, b) => rank(a[1]) - rank(b[1]) || a[1].icon - b[1].icon) : [];
  const isType = i => !type || (T ? deeds.typeOf(i, type) : itemStats(i)?.type === type);
  const text = i => [i.name, itemStats(i)?.type || '', ...licenses(i).flatMap(l => l.jobs.map(jobWords)), ...(users(i) || []).filter(u => u.state === 'now' || u.state === 'later').map(u => u.name), ...passives(i), T ? deeds.wordsOf(i) : i.stats ? '' : helpOf(i)].join('\n').toLowerCase(), phrase = w.join(' ');
  let rows = all.filter(i => isType(i) && (!state || (state === 'noted' ? noteOf(i) : (state === 'found') === seen(i.id))) && (!w.length || w.every(x => text(i).includes(x))));
  if (w.length > 1 && rows.some(i => text(i).includes(phrase))) rows = rows.filter(i => text(i).includes(phrase)); // "immune: earth" means that, not one immunity and some earth
  if (!head.firstChild) head.innerHTML = '<input id="narrow" type="search" aria-label="Filter This List" autocomplete="off"><div class="types states" id="states" role="group" aria-label="Show"></div><p id="tally"></p><div class="checks" id="spoil">' + tick('stats') + '</div><div id="types" class="types" role="group" aria-label="Show One Type"></div><div id="titles"></div>';
  head.querySelector('#narrow').placeholder = T ? T.filter : worn ? 'Filter by Name, Passive or Job' : 'Filter by Name';
  head.querySelector('#states').innerHTML = STATES.filter(([k]) => k !== 'noted' || state === k || Object.values(S.G.items).some(noteOf)).map(([k, n]) => `<button data-state="${k}" aria-pressed="${k === state}">${n}</button>`).join('');
  head.querySelector('#spoil').hidden = !randomized() || !worn; // only gear has stats to hide
  refreshTicks(head);
  const part = type ? all.filter(isType) : all;
  head.querySelector('#tally').textContent = `${part.filter(i => seen(i.id)).length} of ${part.length} Found`;
  const mixed = cat === 4 || cat === 7; // all of them have the same picture, so it says nothing
  head.querySelector('#types').innerHTML = types.length ? `<button data-type="" aria-pressed="${!type}">All</button>` + types.map(([t, i]) => `<button data-type="${esc(t)}" ${mixed ? 'class="plain"' : ''} aria-pressed="${t === type}">${i && !mixed ? icon(i, 24) : ''}${esc(t)}</button>`).join('') : '';
  const sel = showing().kind === 'item' ? showing().id : null, sheet = worn && statsAreReal() || !!T, shape = SHAPES[cat], X = T ? deeds : gear;
  const cols = T ? T.cols : sheet ? gear.COLUMNS[shape].filter(k => !(cat === 2 && type) || (type === 'Shield' ? k !== 'def' && k !== 'mres' : k !== 'evade' && k !== 'mevade')) : [];
  const look = !sheet ? '' : T ? `gear sheet ${shape}` : `gear ${shape}${cat === 2 && type ? ' one' : ''}`, people = roomFor(ul.parentElement), who = sheet && (!T || T.who);
  const kind = k => T ? `d-${k}` : `k-${k}${gear.isNumber(k) || k === 'extra' || k === 'aug' ? '' : ' k-fx'}`;
  head.querySelector('#titles').innerHTML = !sheet ? '' : `<div class="line ${look} columns"><i></i>${[['k-name', 'name', 'Name', 'Sort by Name'], ...(who ? [['k-who', 'who', people ? 'License' : '', 'Who in your party can use it. Pale: they still have to learn the License.']] : []), ...cols.map(k => [kind(k), k, ...X.titleOf(k)])]
    .map(([c, k, n, tip]) => `<button class="${c}" data-by="${k}" title="${esc(tip)}" ${k === by ? `data-dir="${down ? 'down' : 'up'}"` : ''}>${n}</button>`).join('')}${T ? '' : '<span class="k-words">What It Does</span>'}<span class="k-have">Have</span></div>`;
  const ordered = sheet && (by === 'name' || by === 'who' && who || cols.includes(by));
  if (ordered) {
    const value = i => by === 'name' ? i.name : by === 'who' ? usable(i) || '' : T ? deeds.valueOf(i, by) : known(i) && itemStats(i) ? gear.valueOf(itemStats(i), by) : '', empty = v => v === '' || v === -1;
    const v = new Map(rows.map(i => [i, value(i)])), turn = down ? -1 : 1;
    rows.sort((x, y) => { const a = v.get(x), b = v.get(y); return empty(a) - empty(b) || (empty(a) ? 0 : turn * (typeof a === 'number' ? a - b : a.localeCompare(b))); });
  }
  const line = i => {
    const n = countNow(i.id), mine = had(i.id) || i.id === BARE, s = worn && itemStats(i);
    const facts = T ? cols.map(k => deeds.cell(i, k)).join('') : !sheet || !s ? `<span class="ps">${esc((i.act != null ? licenses(i).map(l => l.name + letters(l)) : passives(i).slice(0, 4)).join(', '))}</span>` : known(i) ? cols.map(k => gear.cell(s, k)).join('') : '';
    return `<li><button class="line ${look} ${mine ? '' : seen(i.id) ? 'shop' : 'missing'}" data-item="${i.id}" ${i.id === sel ? 'aria-current="true"' : ''}>${icon(i, 30)}<span class="nm${i.name.length > 14 ? ' long' : ''}">${esc(i.name)}${noteOf(i) ? `<i class="noted" title="Your Note: ${esc(noteOf(i))}"></i>` : ''}</span>${who ? faces(i) : ''}${facts}<b>${n || (mine ? '\u2713' : seen(i.id) ? '<small title="You Have Seen It, but Never Had It">Seen</small>' : '')}</b>${sheet && s && known(i) ? `<small class="words">${gear.inWords(s)}</small>` : !T && !i.stats && moveLine(i) ? `<small class="does">${moveLine(i)}</small>` : ''}</button></li>`;
  };
  const groups = T?.parts && !type && !ordered ? T.types.map(t => [t, rows.filter(i => deeds.typeOf(i, t))]).filter(g => g[1].length) : null;
  ul.innerHTML = (groups ? groups.map(([t, l]) => `<li class="zone"><h3>${esc(t)}<span>${l.filter(i => seen(i.id)).length} of ${l.length}</span></h3></li>${l.map(line).join('')}`) : rows.map(line)).join('')
    || `<li class="empty">${words ? 'Nothing matches that filter.' : state === 'noted' ? 'No notes here yet. Every page of an item has a place for one at the bottom.' : state === 'missing' ? 'You have found them all.' : type ? 'Nothing right now.' : 'Nothing found yet. Items appear here once you have them or see them in a shop.'}</li>`;
}
export function selectCat(k) { cat = k; words = ''; const n = head.querySelector('#narrow'); if (n) n.value = ''; renderItems(); ul.scrollTop = 0; }
export const setType = t => { only[cat] = t === only[cat] ? '' : t; renderItems(); ul.scrollTop = 0; };
export const catOf = id => CATS.findIndex(c => c[1](S.G.items[id]));
export function sortBy(k) { // a click turns the order around, a third one brings back the order of the game
  const first = table() ? deeds.isNumber(k) || k === 'who' : gear.isNumber(k) || k === 'extra' || k === 'who', [by, down] = sorted[cat] || [];
  sorted[cat] = by !== k ? [k, first] : down === first ? [k, !first] : null;
  renderItems(); ul.scrollTop = 0;
}
export const setWords = v => { words = v; renderItems(); };
export const setState = k => { state = k; renderItems(); ul.scrollTop = 0; };
