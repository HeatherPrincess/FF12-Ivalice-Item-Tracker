// The Shops view: every merchant, zone by zone, with a check on the ones you have found.
import { S, met, stock, shopOpen, homeNow, price, esc } from './store.js';
import { showing } from './panel.js';
import { areaName, goodsByKind } from './words.js';
import { sign, SIGNS } from './icons.js';
import { missingLoot, helps } from './bazaar.js';

const STATES = [['', 'All'], ['met', 'Discovered'], ['new', 'Not Discovered Yet']];
const SKY = 'sky'; // the airships are no part of the map
const root = document.getElementById('shop-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), ul = root.querySelector('.list');
let place = 'all', only = '', words = '', type = null;

head.innerHTML = `<input class="narrow" type="search" placeholder="Filter by Shop, Place or Item" aria-label="Filter This List" autocomplete="off"><div class="types states" role="group" aria-label="Show">${STATES.map(([k, n]) => `<button data-only="${k}">${n}</button>`).join('')}</div><p></p>
  <div class="types" role="group" aria-label="Show One Kind of Shop"><button data-sign="">All</button>${SIGNS.map((n, k) => `<button data-sign="${k}">${sign(k, 22)}${n}</button>`).join('')}</div>`;
const again = () => { renderShops(); ul.scrollTop = 0; };
nav.onclick = e => { const b = e.target.closest('button'); if (b) { place = b.dataset.place; again(); } };
head.addEventListener('input', e => { if (e.target.matches('.narrow')) { words = e.target.value; again(); } });
head.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.sign != null) type = b.dataset.sign === '' ? null : +b.dataset.sign; else only = b.dataset.only; again(); });

const zoneName = z => z === SKY ? 'Skyferry' : S.G.regions[z].name;
function zones() { // [zone, shops in it]; a merchant who moves on is listed in both places
  const m = new Map();
  for (const s of S.G.shops) for (const a of s.at) { const z = S.G.areas[a].home ?? SKY; if (!m.has(z)) m.set(z, []); if (!m.get(z).some(x => x.s === s)) m.get(z).push({ s, a }); }
  return [...m].sort(([a], [b]) => (a === SKY) - (b === SKY) || zoneName(a).localeCompare(zoneName(b)));
}

export function renderShops() {
  if (!S.P) return;
  const all = zones(), home = homeNow(), w = words.toLowerCase().split(/\s+/).filter(Boolean), phrase = w.join(' '), G = S.G;
  const found = l => l.filter(x => met(x.s.index)).length, here = home == null ? null : all.find(([z]) => z === home);
  if (place === 'here' && home == null) place = 'all';
  const link = (k, n, c, done) => `<button data-place="${k}" ${String(k) === place ? 'aria-current="true"' : ''}><span>${esc(n)}</span><b ${done ? 'class="full"' : ''}>${c}</b></button>`, part = l => [`${found(l)}/${l.length}`, found(l) === l.length];
  const every = G.shops.map(s => ({ s }));
  nav.innerHTML = link('all', 'Everywhere', ...part(every)) + (home != null ? link('here', 'Where You Are', ...(here ? part(here[1]) : [0])) : '') + all.map(([z, l]) => link(z, zoneName(z), ...part(l))).join('');

  const shown = place === 'all' ? all : place === 'here' ? here ? [here] : [] : all.filter(([z]) => String(z) === place);
  let rows = shown.map(([z, l]) => [z, l, l.map(({ s, a }) => {
    const known = met(s.index), st = known ? stock(s.index) : null, goods = st ? st.now.map(i => G.items[i]).filter(Boolean) : [], kinds = goodsByKind(goods);
    const name = known ? s.name : 'Undiscovered Merchant', spot = s.route ? `Between ${s.route}` : G.areas[a].name || 'Unnamed Place';
    const text = [name, spot, zoneName(z), SIGNS[s.sign], ...kinds.map(k => k[0]), ...goods.map(i => i.name)].join('\n').toLowerCase();
    return { s, a, known, st, goods, kinds, name, spot, text, whole: text.includes(phrase) };
  }).filter(r => (type === null || r.s.sign === type) && (!only || (only === 'met') === r.known) && w.every(x => r.text.includes(x)))]).filter(x => x[2].length);
  if (rows.some(x => x[2].some(r => r.whole))) rows = rows.map(([z, l, r]) => [z, l, r.filter(x => x.whole)]).filter(x => x[2].length); // "hi-potion" means that item, not a hi-something and a potion

  const scope = place === 'all' ? every : shown.flatMap(x => x[1]);
  head.querySelector('p').textContent = `${found(scope)} of ${scope.length} Discovered`;
  head.querySelectorAll('[data-only]').forEach(b => b.setAttribute('aria-pressed', b.dataset.only === only));
  head.querySelectorAll('[data-sign]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sign === String(type ?? '')));
  const sel = showing().kind === 'shop' ? String(showing().id) : null;
  const lack = helps() ? missingLoot() : new Map(), farm = r => r.goods.filter(i => lack.has(i.id)).map(i => i.name);
  const about = r => {
    const hits = w.length ? r.goods.filter(i => i.name.toLowerCase().includes(phrase)) : [];
    if (hits.length) return hits.slice(0, 6).map(i => esc(i.name) + (price(i) ? ` <em>${price(i).toLocaleString('en-US')} gil</em>` : '')).join(', ') + (hits.length > 6 ? ` and ${hits.length - 6} More` : '');
    return r.kinds.length ? r.kinds.map(([k, l]) => `${esc(k)} ${l.length}`).join(', ') : r.st && !r.st.known ? 'Goods Not Known Yet' : 'Nothing for Sale Yet';
  };
  ul.innerHTML = rows.map(([z, l, list]) => `<li class="zone"><h3>${esc(zoneName(z))}<span class="${found(l) === l.length ? 'full' : ''}">${found(l)} of ${l.length}</span></h3></li>` + list.map(r =>
    `<li><button class="line stall ${r.known ? 'found' : shopOpen(r.s, r.a) ? '' : 'far'}" data-go="shop:${r.s.index}" ${String(r.s.index) === sel ? 'aria-current="true"' : ''}><i role="img" aria-label="${r.known ? 'Discovered' : 'Not Discovered Yet'}" ${r.known || shopOpen(r.s, r.a) ? '' : 'title="You cannot get here yet"'}></i>${sign(r.s.sign, 30)}<span class="nm">${esc(r.name)}</span><span class="ps" title="${esc(areaName(r.a))}">${esc(r.spot)}</span>${r.known ? `<small>${about(r)}</small>${farm(r).length ? `<small class="farm">For the Bazaar: ${esc(farm(r).join(', '))}</small>` : ''}` : ''}</button></li>`).join('')).join('')
    || `<li class="empty">${words ? 'Nothing matches that filter. Goods can be found here once you have talked to the merchant.' : place === 'here' && !here ? 'No merchants here.' : only === 'met' ? 'None discovered yet. Talk to a merchant in the game and they are checked off here.' : type !== null ? 'No such shop here.' : 'You have discovered them all.'}</li>`;
}
