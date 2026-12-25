// The Bazaar: what it makes, how much of the loot for it is there, and where the player can get the rest.
// Loot only counts once it was sold to a shop. Where to get it is only said about enemies and merchants the player has met.
import { S, recipes, met, stock, foeBook, foesKnown, visited, homeNow, hereNow, had, isRevealed, randomized, price, esc } from './store.js';
import { drops, steals, poaches } from './chances.js';
import { icon } from './icons.js';
import { isOn } from './switches.js';
import { areaName } from './words.js';

const last = k => S.live.data?.[k] ?? S.P.last[k];
export const soldOf = id => last('sold')?.[id] || 0;
export const carried = id => (S.live.data ? S.live.data.items[id] : S.P.last.stuff ? S.P.last.stuff[id] : S.P.items[id]) || 0;
const shown = w => w.had || isRevealed('ware:' + w.i);
const secretKey = w => randomized() && !shown(w) ? w.gives.find(([id]) => S.G.items[id]?.cat === 'Key' && !had(id) && !isRevealed('src:' + id))?.[0] : null;
export const tells = w => !randomized() || shown(w) || isOn('bazaar') && !secretKey(w); // may the app say what this recipe gives? It is a surprise until it was bought
export const wanted = i => !!S.P.wanted?.includes(String(i));

let made = null, all = [], lack = new Map(), found = new Map();
export function wares() { // every recipe with what is there and what is missing
  if (made === S.w) return all;
  made = S.w; found = new Map(); lack = new Map();
  const bought = new Set(last('bought') || []), offered = new Set(last('offered') || []);
  all = recipes().map((r, i) => {
    const once = bought.has(i) && r.kind !== 1; // its loot is used up then
    const needs = r.needs.map(([id, n]) => ({ id, n, have: once ? n : Math.min(n, carried(id) + soldOf(id)), sold: once ? n : Math.min(n, soldOf(id)) })), full = needs.length > 0 && needs.every(x => x.have >= x.n);
    const status = once ? 'done' : offered.has(i) || full ? 'open' : 'locked';
    return { ...r, i, needs, status, had: bought.has(i), offered: offered.has(i), left: needs.filter(x => x.have < x.n).length, part: needs.length ? needs.reduce((s, x) => s + x.have / x.n, 0) / needs.length : 0 };
  });
  const list = all.filter(w => w.status === 'locked'), mine = list.filter(w => wanted(w.i)); // what the player chose, or else what is begun already
  for (const w of mine.length ? mine : list.filter(w => w.part > 0)) for (const x of w.needs) if (x.have < x.n) lack.set(x.id, [...lack.get(x.id) || [], w]);
  return all;
}
export const missingLoot = () => { wares(); return lack; }; // { loot: the goods it is for }

const chance = (k, odds) => k.includes(':') ? odds?.[0] || 0 : k.startsWith('drop') ? drops(k)[0][0] : k.startsWith('steal') ? steals(k)[0] : poaches(k)[0];
const WAY = k => k.includes(':') ? 'drop' : k.replace(/\d$/, '');
let book = null, holders = null; // item -> which enemies have it, how and where
export function heldBy(id) {
  if (!foesKnown()) return [];
  if (book !== foeBook()) {
    book = foeBook(); holders = new Map();
    for (const f of book.values()) for (const [k, m] of f.ways) for (const [i, areas] of m) { if (!holders.has(i)) holders.set(i, []); holders.get(i).push({ f, k, areas }); }
  }
  return holders.get(id) || [];
}
export function carriers(id) { // enemies the player has met that have it: where the player is first, then the likeliest
  wares();
  if (found.has(id)) return found.get(id);
  const out = [], home = homeNow(), here = hereNow();
  const best = new Map();
  for (const { f, k, areas } of heldBy(id)) for (const a of areas) if (visited(a) && f.groups.some(g => g.a === a && (g.kind === 'usual' || g.kind === 'rare'))) {
    const c = chance(k, [...f.odds.get(k + id) || []]), near = a === here ? 2 : S.G.areas[a].home === home ? 1 : 0, was = best.get(f);
    if (!was || near > was.near || near === was.near && c > was.c) best.set(f, { name: f.name, a, c, way: WAY(k), near, needs: k.split(':')[1] });
  }
  out.push(...best.values());
  out.sort((x, y) => y.near - x.near || y.c - x.c);
  found.set(id, out);
  return out;
}
export const sellers = id => S.P.met.map(Number).filter(i => S.G.shops[i] && stock(i).now.includes(id));
export const helps = () => isOn('farm');
const say = f => `${f.name}, ${f.c}% ${f.way}`;
export const whereOf = (id, n = 2) => [...carriers(id).slice(0, n).map(say), ...sellers(id).slice(0, 1).map(i => `Sold by ${S.G.shops[i].name}`)];

// ---------------------------------------------------------------- in the Progress tab
const names = w => !tells(w) ? isOn('bazaar') ? 'A Key Item' : 'Unknown Item' : w.gives.map(([id, n]) => (n > 1 ? `${n} \u00d7 ` : '') + (S.G.items[id]?.name || 'Something')).join(', ');
const row = w => ({ key: 'w:' + w.i, w, go: 'ware:' + w.i, status: w.status, text: w.name, place: names(w), words: w.needs.map(x => S.G.items[x.id]?.name).join(' ') });
export function wareZones() {
  const l = wares().map(row), by = f => l.filter(f), near = (a, b) => b.w.part - a.w.part || a.w.left - b.w.left || a.w.gil - b.w.gil;
  return [['You Can Get These', by(r => r.status === 'open')], ['On Your List', by(r => r.status === 'locked' && wanted(r.w.i)).sort(near)], ['You Have Some of the Loot', by(r => r.status === 'locked' && !wanted(r.w.i) && r.w.part > 0).sort(near)],
    ['Not Started Yet', by(r => r.status === 'locked' && !wanted(r.w.i) && !r.w.part && r.w.needs.length).sort(near)], ['No Loot Needed', by(r => r.status === 'locked' && !r.w.needs.length)], ['Bought', by(r => r.status === 'done')]].map(([name, rows]) => ({ name, rows })).filter(z => z.rows.length);
}
export const wareCount = () => [wares().filter(w => w.status === 'done').length, wares().length];
const chip = x => `<span class="chip${x.have >= x.n ? ' full' : ''}">${icon(S.G.items[x.id], 20)}${esc(S.G.items[x.id]?.name || x.id)} <b>${x.have}/${x.n}</b></span>`;
const need = (x, over) => `<li><button class="chip need${x.have >= x.n ? ' full' : ''}" data-go="item:${x.id}" data-item="${x.id}">${icon(S.G.items[x.id], 24)}<span>${esc(S.G.items[x.id]?.name || x.id)}</span><small>${over ? '' : x.sold >= x.n ? 'Sold' : x.have > x.sold ? `Sell ${x.have - x.sold}` : ''}</small><b>${x.have}/${x.n}</b></button></li>`;
export const unknown = '<span class="item"><i class="secret small">?</i><span>Unknown Item</span></span>';
export function wareLine(r, sel) {
  const { w } = r, item = S.G.items[w.gives[0]?.[0]], lacking = w.needs.filter(x => x.have < x.n);
  const state = w.status === 'done' ? 'Bought' : w.offered ? 'In the Bazaar Now' : w.status === 'open' ? 'Sell the Loot to a Shop' : w.needs.length ? '' : 'The Game Decides When';
  const tips = helps() && w.status === 'locked' ? lacking.map(x => [x, whereOf(x.id)]).filter(x => x[1].length).map(([x, l]) => `<span><b>${esc(S.G.items[x.id].name)}</b> ${esc(l.join('; '))}</span>`).join('') : '';
  return `<li class="clue whole ware ${w.status}"><button class="line step" data-go="${r.go}" ${r.go === sel ? 'aria-current="true"' : ''}>${item && tells(w) ? icon(item, 30) : '<i class="secret">?</i>'}<span class="nm">${esc(r.place)}<small>${esc(w.name)}</small></span><span class="chips">${w.needs.map(chip).join('')}</span><em>${w.gil.toLocaleString('en-US')} gil${state ? `<small>${state}</small>` : ''}</em>${tips ? `<span class="tips">${tips}</span>` : ''}</button></li>`;
}
// what to go for now: goods that are ready, and enemies nearby that have missing loot
export const readyWares = () => wares().filter(w => w.status === 'open').map(row);
export function hunting() {
  const out = new Map();
  if (helps()) for (const [id, goods] of missingLoot()) for (const f of carriers(id).filter(f => f.near)) {
    const k = f.name + '@' + f.a, r = out.get(k) || { key: 'h:' + k, go: 'foe:' + k, status: 'open', name: '', text: f.name, near: f.near, loot: [], place: areaName(f.a), region: S.G.areas[f.a].home };
    r.loot.push(id); r.best = Math.max(r.best || 0, f.c); r.for = [...new Set([...r.for || [], ...goods])]; out.set(k, r);
  }
  return [...out.values()].sort((a, b) => b.near - a.near || b.loot.length - a.loot.length || b.best - a.best).map(r => ({ ...r, icon: S.G.items[r.loot[0]], name: '', state: `For ${r.for.slice(0, 2).map(w => w.name).join(', ')}${r.for.length > 2 ? ` and ${r.for.length - 2} More` : ''}`, text: `${r.text}: ${r.loot.map(i => S.G.items[i].name).join(', ')}` }));
}

// ---------------------------------------------------------------- in the panel; ui: the panel's own building blocks
export function warePage(i, ui) {
  const w = wares()[i], on = wanted(i);
  let out = `<div class="title">${tells(w) ? icon(S.G.items[w.gives[0][0]], 44) : '<i class="secret large">?</i>'}<div>${ui.h(w.name, `Bazaar, ${w.gil.toLocaleString('en-US')} gil`)}</div></div>`;
  out += `<p class="lead">${w.status === 'done' ? 'You bought it.' : w.offered ? 'It is in the Bazaar of every shop now.' : w.status === 'open' ? 'You have all the loot. Sell it to any shop, then look into the Bazaar.' : w.needs.length ? `${w.left} of ${w.needs.length} kinds of loot still missing.` : 'It needs no loot. The game puts it into the Bazaar at some point, after enough talks with merchants or looks at the hunt boards.'}</p>`;
  const key = secretKey(w), own = isRevealed('ware:' + i) && !w.had && !isOn('bazaar'), act = 'reveal:ware:' + i, ask = 'Show What It Is';
  out += ui.sec('What You Get', tells(w) ? ui.list(w.gives.map(x => ui.itemRow(...x))) + (own ? `<p class="toggle">${ui.btn('hide:ware:' + i, 'Hide What It Is')}</p>` : '')
    : ui.list([unknown]) + `<p class="toggle">${key ? ui.careful(act, ask, 'It is a Key Item. This gives away which one. Really show it?', 'Yes, Show It') : ui.btn(act, ask)}</p><p class="dim">It is shown as soon as you have bought it.</p>`);
  if (w.needs.length) out += ui.sec('What You Need', `<ul class="musts">${w.needs.map(x => need(x, w.status === 'done')).join('')}</ul>`);
  if (w.status !== 'locked') return out;
  const none = [];
  for (const x of w.needs.filter(x => x.have < x.n)) {
    const foes = carriers(x.id), shops = sellers(x.id), rest = foes.length > 6 ? foes.length - 6 : 0;
    if (!foes.length && !shops.length) { none.push(S.G.items[x.id].name); continue; }
    out += ui.sec(`Where to Get ${S.G.items[x.id].name}`, ui.list([...foes.slice(0, 6).map(f => `<button class="place two" data-go="foe:${esc(f.name)}@${f.a}"><span>${esc(f.name)}<small>${esc(areaName(f.a))}${f.near === 2 ? ', You Are Here' : ''}</small></span><em>${f.c}% ${f.way}</em></button>`),
      ...shops.map(s => `<button class="place two" data-go="shop:${s}"><span>${esc(S.G.shops[s].name)}<small>${esc(areaName(S.G.shops[s].at[0]))}</small></span><em>${price(S.G.items[x.id]).toLocaleString('en-US')} gil</em></button>`)]) + (rest ? `<p class="dim">and ${rest} More</p>` : ''));
  }
  if (none.length) out += ui.sec('Not Seen Yet', `<p class="dim">${foesKnown() ? `Nobody you have met so far has ${esc(none.join(' or '))}.` : 'The app needs the files your randomizer made to say who has the loot; see Options.'}</p>`);
  if (w.needs.length) out += ui.sec('Your List', `<p>${ui.btn('want:' + i, on ? 'On Your List' : 'Put It on Your List', on ? 'on' : '')}</p><p class="dim">${on ? 'The loot you still need is marked under Enemies, Shops and What to Do Now.' : 'If your list has goods on it, only their loot is marked under Enemies, Shops and What to Do Now. If your list is empty, the loot for everything you have started is marked.'}</p>`);
  return out;
}
