// The Enemies tab, first part: the monsters, who lives where, at what level, and what they carry. The bosses are the second part (bosses.js).
import { S, foeBook, foesKnown, foeStats, span, visited, homeNow, hereNow, esc } from './store.js';
import { showing } from './panel.js';
import { several, range, middle, half } from './words.js';
import { isOn, tick, refreshTicks } from './switches.js';
import { missingLoot, helps } from './bazaar.js';
import { weakTo, weakWords, natureShown } from './nature.js';

const TYPES = [['', 'All'], ['usual', 'Common'], ['rare', 'Rare and Unusual'], ['farm', 'Needed for the Bazaar']];
const COLUMNS = [['name', 'Enemy'], ['where', 'Where'], ['lv', 'Level'], ['hp', 'HP'], ['exp', 'EXP']];
const KINDS = [['foes', 'Monsters'], ['bosses', 'Bosses']], roams = g => g.kind !== 'hunt' && g.kind !== 'boss';
export const foeTabs = now => `<div class="types views" role="tablist" aria-label="Enemies">${KINDS.map(([k, n]) => `<button role="tab" data-view="${k}" aria-selected="${k === now}">${n}</button>`).join('')}</div>`;
const root = document.getElementById('foe-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), ul = root.querySelector('.list');
let place = 'all', type = '', words = '', from = 0, to = 0, by = 'lv', down = false;

head.innerHTML = `${foeTabs('foes')}<input class="narrow" type="search" aria-label="Filter This List" autocomplete="off">
  <span class="between">Level <input type="number" min="1" max="99" placeholder="1" aria-label="Lowest Level"> to <input type="number" min="1" max="99" placeholder="99" aria-label="Highest Level"></span><p></p>
  <div class="checks">${tick('foeloot')}${tick('weak')}${tick('middle')}${tick('allfoes')}</div>
  <div class="types" role="group" aria-label="Show One Kind">${TYPES.map(([k, n]) => `<button data-only="${k}">${n}</button>`).join('')}</div>
  <div class="note" hidden>These are the enemies of the original game. For the ones in your game the app needs the files your randomizer made; see Options.</div>
  <div class="line foe columns"><i></i>${COLUMNS.map(([k, n]) => `<button data-by="${k}">${n}</button>`).join('')}</div>`;
const [low, high] = head.querySelectorAll('[type=number]');
const again = () => { renderEnemies(); ul.scrollTop = 0; };
nav.onclick = e => { const b = e.target.closest('button'); if (b) { place = b.dataset.place; again(); } };
head.addEventListener('input', e => {
  if (e.target.matches('.narrow')) words = e.target.value;
  else if (e.target === low || e.target === high) { from = +low.value || 0; to = +high.value || 0; } else return;
  again();
});
head.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.view) return;
  if (b.dataset.by) { down = by === b.dataset.by ? !down : ['hp', 'exp'].includes(b.dataset.by); by = b.dataset.by; } else type = b.dataset.only;
  again();
});

export const showLoot = () => isOn('foeloot');
export const showFoes = () => isOn('allfoes');

export function renderEnemies() {
  if (!S.P) return;
  const loot = showLoot(), everyone = showFoes(), home = homeNow(), w = words.toLowerCase().split(/\s+/).filter(Boolean), G = S.G;
  if (place === 'here' && home == null) place = 'all';
  const all = [...foeBook().values()].filter(f => f.groups.some(roams)), known = f => everyone || f.groups.some(g => visited(g.a)), met = all.filter(known);
  // the places on the left, with how many of their enemies you have met
  const perPlace = new Map(); for (const f of all) for (const g of f.groups) if (roams(g)) { const r = G.areas[g.a].home; if (!perPlace.has(r)) perPlace.set(r, new Set()); perPlace.get(r).add(f); }
  if (place !== 'all' && place !== 'here' && !perPlace.has(+place)) place = 'all';
  const part = l => { const n = l.filter(known).length; return `<b ${l.length && n === l.length ? 'class="full"' : ''}>${n}/${l.length}</b>`; };
  const link = (k, n, l) => `<button data-place="${k}" ${String(k) === place ? 'aria-current="true"' : ''}><span>${esc(n)}</span>${part(l)}</button>`;
  nav.innerHTML = link('all', 'Everywhere', all) + (home != null ? link('here', 'Where You Are', [...perPlace.get(home) || []]) : '')
    + [...perPlace].map(([r, s]) => [r, G.regions[r].name, [...s]]).sort((a, b) => a[1].localeCompare(b[1])).map(x => link(...x)).join('');
  // the list: a filter picks groups, so an enemy shows the level and the places that match
  const lack = helps() ? missingLoot() : new Map();
  const at = place === 'here' ? home : place === 'all' ? null : +place, phrase = w.join(' ');
  let rows = [];
  for (const f of all) {
    const sure = known(f);
    if (!sure && (from || to)) continue; // its level is not known yet
    const l = f.groups.filter(g => roams(g) && (at == null || G.areas[g.a].home === at) && (!type || type === 'farm' || g.kind === type) && (!from || g.u.lv + g.u.r >= from) && (!to || g.u.lv <= to));
    if (!l.length) continue;
    const things = loot && sure ? [...new Set([...f.ways].filter(([, m]) => [...m.values()].some(s => l.some(g => s.has(g.a)))).flatMap(([, m]) => [...m.keys()]))].map(i => G.items[i]?.name).filter(Boolean) : [];
    const farm = sure && lack.size ? [...lack.keys()].filter(i => [...f.ways.values()].some(m => l.some(g => visited(g.a) && m.get(i)?.has(g.a)))) : [];
    if (type === 'farm' && !farm.length) continue;
    const spots = [...new Set(l.map(g => at == null ? G.regions[G.areas[g.a].home].name : G.areas[g.a].name || 'Unnamed Place'))];
    const name = sure ? f.name : 'Unknown Enemy', text = [name, ...spots, ...l.map(g => G.areas[g.a].name), ...things, ...(sure && natureShown() ? weakWords(l) : [])].join('\n').toLowerCase();
    if (!w.every(x => text.includes(x))) continue;
    const st = l.map(g => foeStats(g.a, g.u)).filter(Boolean), of = k => st.length ? st.map(s => s[k]) : null;
    const hit = w.length ? things.filter(t => w.some(x => t.toLowerCase().includes(x))) : [];
    rows.push({ weak: sure && isOn('weak') ? weakTo(l) : '', farm, whole: text.includes(phrase), id: f.name, sure, name, where: spots, lv: sure ? l.map(g => [g.u.lv, g.u.lv + g.u.r]) : null, at: at == null ? '' : '@' + (l.find(g => g.a === hereNow()) || l[0]).a, hp: sure ? of('hp') : null, exp: sure ? of('exp') : null, things: [...new Set([...hit, ...things])] });
  }
  if (rows.some(r => r.whole)) rows = rows.filter(r => r.whole); // "wolf pelt" means that item, not a wolf and some pelt
  const value = r => by === 'name' ? r.name : by === 'where' ? r.where[0] : r[by] ? middle() ? half(r[by]) : span(r[by])[down ? 1 : 0] : -1;
  rows.sort((a, b) => { if (a.sure !== b.sure) return b.sure - a.sure; if (!a.sure) return a.where[0].localeCompare(b.where[0]); const x = value(a), y = value(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (down ? -1 : 1) || a.name.localeCompare(b.name); });
  // the head
  head.querySelector('.narrow').placeholder = loot ? 'Filter by Name, Place, Item or Weakness' : 'Filter by Name, Place or Weakness';
  refreshTicks(head);
  const n = rows.filter(r => r.sure).length;
  head.querySelector('p').textContent = everyone ? `${n} ${n === 1 ? 'Enemy' : 'Enemies'}` : `${n} of ${rows.length} Met`;
  head.querySelector('.note').hidden = foesKnown();
  head.querySelectorAll('[data-only]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.only === type); if (b.dataset.only === 'farm') b.hidden = !helps() && type !== 'farm'; });
  head.querySelectorAll('[data-by]').forEach(b => { b.dataset.dir = b.dataset.by === by ? (down ? 'down' : 'up') : ''; });
  const sel = showing().kind === 'foe' ? showing().id.split('@')[0] : null, some = l => `<span class="ps" title="${esc(l.join(', '))}">${esc(l[0])}${l.length > 1 ? ` and ${l.length - 1} More` : ''}</span>`, num = l => l ? `<em title="${range(span(l))}">${several(l)}</em>` : '<em></em>';
  ul.innerHTML = rows.map(r => `<li><button class="line foe ${r.sure ? '' : 'missing'}" data-go="foe:${esc(r.id)}${r.at}" ${r.id === sel ? 'aria-current="true"' : ''}><i class="foe"></i><span class="nm">${esc(r.name)}</span>${some(r.where)}${num(r.lv)}${num(r.hp)}${num(r.exp)}${r.things.length ? `<small>${esc(r.things.join(', '))}</small>` : ''}${r.weak ? `<small class="weak">${r.weak}</small>` : ''}${r.farm.length ? `<small class="farm">For the Bazaar: ${esc(r.farm.map(i => G.items[i].name).join(', '))}</small>` : ''}</button></li>`).join('')
    || `<li class="empty">${type === 'farm' ? 'Nobody you have met here has loot that you still miss. The Bazaar in the Progress tab shows what you need.' : 'Nothing matches these filters.'}</li>`;
}
