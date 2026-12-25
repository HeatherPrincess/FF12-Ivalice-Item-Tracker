// The Latest Loot view: everything that was found, bought or seen in a shop, the newest first, with what it does.
import { S, had, countNow, itemStats, statsAreReal, statsKnown, licenses, price, openWorld, setting, looking, esc } from './store.js';
import { icon } from './icons.js';
import { showing } from './panel.js';
import { faces, letters, roomFor, usable } from './party.js';
import { STATS, cell, brief, valueOf, titleOf } from './effects.js';
import { areaName, dayOf, kindName, KIND_NAMES } from './words.js';
import { isOn } from './switches.js';

const STATES = [['', 'All'], ['found', 'Found'], ['b', 'Bought'], ['s', 'Seen in Shops']];
const MOST = 300; // rows on the page at once
const FX = ['elem', 'hit', 'boost', 'absorb', 'immune', 'half', 'weak', 'auto'];
// two things that no item has at the same time share a column, one title above the other
const TITLES = [['name', 'Name', 'Sort by Name'], ['who', 'License', 'Who in your party can use it. Pale: they still have to learn the License.'],
  ['main', '<span>Attack</span><span class="second">Defense</span>', 'Attack of Weapons, Defense of Everything You Wear'], ['side', '<span>Evade</span><span class="second">Magick Resist</span>', 'Evade of weapons and shields, Magick Resist of everything you wear'],
  ['extra', ...titleOf('extra')], ...FX.map(k => [k, ...titleOf(k)]), ['aug', ...titleOf('aug')], ['time', 'When', 'Back to the Newest First']];
const root = document.getElementById('loot-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), ul = root.querySelector('.list');
let kind = '', only = '', words = '', by = '', down = false;

head.innerHTML = `<input class="narrow" type="search" placeholder="Filter by Item, Place or Shop" aria-label="Filter This List" autocomplete="off"><div class="types states" role="group" aria-label="Show">${STATES.map(([k, n]) => `<button data-only="${k}">${n}</button>`).join('')}</div><p></p>
  <div class="titles"><div class="line gear got columns"><i></i>${TITLES.map(([k, n, tip]) => `<button class="k-${k}${FX.includes(k) ? ' k-fx' : ''}" data-by="${k}" title="${esc(tip)}">${n}</button>`).join('')}<span class="k-brief">What It Does</span></div></div>`;
const again = () => { renderLoot(); ul.scrollTop = 0; };
nav.onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.kind; again(); } };
head.addEventListener('input', e => { if (e.target.matches('.narrow')) { words = e.target.value; again(); } });
head.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.only != null) only = b.dataset.only;
  else { // like in the Items list: a click turns the order around, a third one brings back the newest first
    const k = b.dataset.by, first = !['name', 'aug', ...FX].includes(k);
    if (k === 'time') by = ''; else if (by !== k) { by = k; down = first; } else if (down === first) down = !first; else by = '';
  }
  again();
});

const stats = i => i.stats && statsAreReal() && statsKnown(i.id) ? itemStats(i) : null;
const main = s => s.kind === 'weapon' || s.kind === 'ammo' ? 'atk' : 'def', side = s => s.kind === 'weapon' || s.kind === 'shield' ? 'evade' : s.kind === 'ammo' ? null : 'mres';
const number = (s, k, col) => !k || !s[k] ? `<em class="k-${col} none">${k && s.kind !== 'shield' ? 0 : '\u2013'}</em>` : `<em class="k-${col}${k === 'def' || k === 'mres' ? ' second' : ''}" title="${STATS[k][0]}">${s[k]}${k === 'evade' && s.mevade ? `<small title="Magick Evade">Magick ${s.mevade}</small>` : ''}</em>`;
const clock = t => new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function where([id, , , how, at]) {
  if (how === 's' || how === 'b') { const s = S.G.shops[at], cost = price(S.G.items[id]); return `${how === 's' ? 'Seen at' : 'Bought from'} ${s ? s.name : 'a Merchant'}${cost ? `, ${cost.toLocaleString('en-US')} gil` : ''}`; }
  return S.G.areas[at] ? `Found in ${areaName(at)}` : 'Found';
}
export const finds = () => S.P.finds.filter(r => S.G.items[r[0]]);
function rows() { // the newest first, then what was there before the app kept a list
  const l = finds().reverse(), listed = new Set(l.filter(r => r[3] !== 's').map(r => r[0]));
  return [...l, ...Object.values(S.G.items).filter(i => had(i.id) && !listed.has(i.id)).map(i => [i.id, 1, 0, '', ''])];
}
export function renderLoot() {
  if (!S.P) return;
  const all = rows().map(r => ({ r, i: S.G.items[r[0]], kind: kindName(S.G.items[r[0]]) })), state = r => r[3] === '' ? 'found' : r[3], part = all.filter(x => !only || state(x.r) === only);
  const link = (k, n) => { const c = k ? part.filter(x => x.kind === k).length : part.length; return `<button data-kind="${k}" ${k === kind ? 'aria-current="true"' : ''}><span>${n}</span><b>${c}</b></button>`; };
  nav.innerHTML = link('', 'Everything') + KIND_NAMES.map(k => link(k, k)).join('');
  const w = words.toLowerCase().split(/\s+/).filter(Boolean);
  let list = part.filter(x => (!kind || x.kind === kind) && w.every(q => `${x.i.name}\n${x.i.stats?.type || ''}\n${where(x.r)}`.toLowerCase().includes(q)));
  roomFor(ul.parentElement);
  head.querySelectorAll('[data-only]').forEach(b => b.setAttribute('aria-pressed', b.dataset.only === only));
  head.querySelectorAll('[data-by]').forEach(b => { if (b.dataset.by === by) b.dataset.dir = down ? 'down' : 'up'; else delete b.dataset.dir; });
  head.querySelector('p').textContent = `${list.length} ${list.length === 1 ? 'item' : 'items'}`;
  if (by) {
    const value = x => { const s = stats(x.i); return by === 'name' ? x.i.name : by === 'who' ? usable(x.i) || '' : !s ? '' : by === 'main' ? s[main(s)] || '' : by === 'side' ? s[side(s)] || '' : valueOf(s, by) || ''; };
    const v = new Map(list.map(x => [x, value(x)])), turn = down ? -1 : 1;
    list = [...list].sort((a, b) => { const p = v.get(a), q = v.get(b); return (p === '') - (q === '') || (p === '' ? 0 : turn * (typeof p === 'number' ? p - q : p.localeCompare(q))); });
  }
  const { kind: k, id } = showing(), sel = k === 'item' ? id : null, more = list.length - MOST;
  let day = null;
  ul.innerHTML = list.slice(0, MOST).map(({ r, i }) => {
    const s = stats(i), d = by ? null : r[2] ? dayOf(r[2]).replace(/^on /, '') : 'before', next = d !== day, n = countNow(i.id); day = d;
    const about = i.cat === 'Key' ? (openWorld() && i.hint) || i.help : i.act != null ? licenses(i).map(l => l.name + letters(l)).join(', ') || i.help : i.stats ? 'Its Stats Are Not Known Yet' : i.help;
    return (next && d ? `<li class="zone"><h3>${d === 'before' ? 'Before the App Was Tracking' : d[0].toUpperCase() + d.slice(1)}</h3></li>` : '') +
      `<li><button class="line gear got ${r[3] === 's' ? 'shop' : ''} ${s ? '' : 'plain'}" data-go="item:${i.id}" ${i.id === sel ? 'aria-current="true"' : ''}>${icon(i, 30)}<span class="nm">${esc(i.name)}${r[1] > 1 ? ` <b>\u00d7${r[1]}</b>` : ''}<small title="${esc(where(r))}">${esc(where(r))}</small></span>${faces(i)}` +
      (s ? number(s, main(s), 'main') + number(s, side(s), 'side') + cell(s, 'extra') + FX.map(x => cell(s, x)).join('') + cell(s, 'aug') + `<span class="brief k-brief">${brief(s)}</span>` : `<span class="k-about">${esc(about || '')}</span>`) +
      `<em class="k-time" title="${n ? `You Have ${n}` : ''}">${r[2] ? clock(r[2]) : '\u2013'}</em></button></li>`;
  }).join('') + (more > 0 ? `<li class="empty dim">${more} older ones. Pick a kind on the left or use the filter to find them.</li>` : '')
    || `<li class="empty">${words ? 'Nothing matches that filter.' : only === 'b' ? 'Nothing bought yet while the app was open.' : only === 's' ? 'Nothing seen in a shop yet. Open one in the game and its goods are listed here.' : 'Nothing here yet. What you find in the game appears here by itself.'}</li>`;
}

// the small window on the map: the last things that were found, and the gil
const corner = document.getElementById('latest'), LAST = 5;
let drawn = '', newest = null; // newest: [playthrough, when the newest thing in the window was found]
export function renderCorner() {
  const rows = S.P ? finds().filter(r => r[3] === '').slice(-LAST).reverse() : [], gain = S.P?.gil?.at(-1), now = !looking() && S.live.state === 'on' ? S.live.data?.gil : null, num = n => n.toLocaleString('en-US');
  corner.hidden = !S.P || !isOn('corner') || !rows.length && !gain && now == null;
  if (corner.hidden) return;
  const at = (a, t) => `${S.G.areas[a] ? `Found in ${areaName(a)}` : 'Found'}${t ? ` ${dayOf(t)}, ${clock(t)}` : ''}`, shut = setting('cornerFolded', false);
  const since = newest?.[0] === S.run ? newest[1] : Infinity, fresh = t => t > since ? ' new' : '', have = id => countNow(id) ? `. You have ${countNow(id)}` : '';
  const facts = i => i.stats && statsAreReal() ? brief(itemStats(i), 16) : '', small = i => facts(i) && `<span class="brief small">${facts(i)}</span>`; // weapons and armor: their stats below the name
  const html = `<button class="bar" data-act="fold:cornerFolded" aria-expanded="${!shut}" title="${shut ? 'Click to Open' : 'Click to Fold'}"><span>Latest Loot</span><i></i></button>` + (shut ? '' :
    (rows.map(([id, n, t, , a]) => `<button class="ware${fresh(t)}" data-go="item:${id}" data-item="${id}" title="${esc(at(a, t) + have(id))}">${icon(S.G.items[id], 24)}<span class="nm">${esc(S.G.items[id].name)}</span>${n > 1 ? `<b>\u00d7${n}</b>` : ''}${small(S.G.items[id])}</button>`).join('') || '<p class="dim">Nothing Found Yet</p>')
    + (gain || now != null ? `<p class="gil${gain ? fresh(gain[2]) : ''}" ${gain ? `title="${esc(`${num(gain[0])} gil. ${at(gain[1], gain[2])}`)}"` : ''}><i class="gilpic"></i><span>${now != null ? `${num(now)} gil` : 'Gil'}</span>${gain ? `<b>+${num(gain[0])}</b>` : ''}</p>` : ''));
  const text = html.replace(/ new(?=")/g, '');
  if (text !== drawn) { drawn = text; corner.innerHTML = html; } // only when something changed, so what just arrived finishes its glow
  newest = [S.run, Math.max(rows[0]?.[2] ?? 0, gain?.[2] ?? 0)];
}
