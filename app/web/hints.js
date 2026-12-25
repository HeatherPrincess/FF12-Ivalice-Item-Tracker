// The Hints view: what the moogles have said, place by place, ticked off as soon as you have it.
import { S, homeNow, visited, areaOpen, isRevealed, esc } from './store.js';
import { showing, pageKey } from './panel.js';
import { icon } from './icons.js';
import { told, hasHints, heard, whatName } from './told.js';
import { areaName, clueWhere, clueGo, waitingText } from './words.js';
import { tick, refreshTicks } from './switches.js';

const STATES = [['todo', 'Still to Get'], ['open', 'Within Reach'], ['done', 'Done'], ['', 'All']];
const NOWHERE = 'none';
const root = document.getElementById('hint-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), ul = root.querySelector('.list');
let place = 'all', only = 'todo', words = '', picked = ''; // picked: the line clicked last, as several can lead to the same page

head.innerHTML = `<input class="narrow" type="search" placeholder="Filter by Item or Place" aria-label="Filter This List" autocomplete="off"><div class="types states" role="group" aria-label="Show">${STATES.map(([k, n]) => `<button data-only="${k}">${n}</button>`).join('')}</div><p></p><div class="checks">${tick('moogles')}${tick('hints')}</div><div class="note" hidden></div>`;
const again = () => { renderHints(); ul.scrollTop = 0; };
nav.onclick = e => { const b = e.target.closest('button'); if (b) { place = b.dataset.place; again(); } };
head.addEventListener('input', e => { if (e.target.matches('.narrow')) { words = e.target.value; again(); } });
head.addEventListener('click', e => { const b = e.target.closest('[data-only]'); if (b) { only = b.dataset.only; again(); } });

ul.addEventListener('click', e => { const b = e.target.closest('.line'); if (b) picked = b.dataset.key; }, true); // before the page opens and this list is drawn again

const zoneOf = h => h.region ?? NOWHERE, zoneName = z => z === NOWHERE ? 'Elsewhere' : S.G.regions[z].name;

export function renderHints() {
  if (!S.P || !hasHints()) return;
  const every = isRevealed('hints'), all = told(every), home = homeNow(), left = l => l.filter(h => h.status !== 'done').length, w = words.toLowerCase().split(/\s+/).filter(Boolean);
  const zones = [...Map.groupBy(all, zoneOf)].sort(([a], [b]) => (a === NOWHERE) - (b === NOWHERE) || zoneName(a).localeCompare(zoneName(b)));
  const names = [...new Set([...zones.map(z => z[0]), ...S.G.moogles.map(a => S.G.areas[a].home)])].sort((a, b) => (a === NOWHERE) - (b === NOWHERE) || zoneName(a).localeCompare(zoneName(b)));
  if (place === 'here' && home == null || !['all', 'here', 'moogles'].includes(place) && !names.some(z => String(z) === place)) place = 'all';
  const link = (k, n, l) => `<button data-place="${k}" ${String(k) === place ? 'aria-current="true"' : ''}><span>${esc(n)}</span><b ${l.length && !left(l) ? 'class="full"' : ''}>${left(l) || ''}</b></button>`;
  nav.innerHTML = link('all', 'Everywhere', all) + (home != null ? link('here', 'Where You Are', all.filter(h => h.region === home)) : '') + `<button data-place="moogles" ${place === 'moogles' ? 'aria-current="true"' : ''}><span>Moogles</span><b>${S.G.moogles.length}</b></button>` + names.map(z => link(z, zoneName(z), all.filter(h => zoneOf(h) === z))).join('');

  const total = S.seed.hints.length, n = heard(), news = head.querySelector('.note');
  head.querySelector('p').textContent = `${n} of ${total} Hints Heard, ${S.G.moogles.length} Moogles Give Them`;
  news.innerHTML = waitingText(); news.hidden = !news.innerHTML;
  head.querySelectorAll('[data-only]').forEach(b => b.setAttribute('aria-pressed', b.dataset.only === only));
  refreshTicks(head);
  const want = h => (!only || (only === 'todo' ? h.status !== 'done' : h.status === only)) && w.every(x => `${whatName(h)} ${clueWhere(h)} ${zoneName(zoneOf(h))}`.toLowerCase().includes(x));
  const shown = zones.filter(([z]) => place === 'all' || (place === 'here' ? z === home : String(z) === place)).map(([z, l]) => [z, l, l.filter(want)]).filter(x => x[2].length);
  const at = showing(), page = pageKey(at), open = shown.flatMap(x => x[2]).filter(h => clueGo(h) === page), one = open.some(h => h.key === picked), here = h => open.includes(h) && (!one || h.key === picked), order = { open: 0, locked: 1, done: 2 };
  const inZone = a => place === 'all' || place === 'moogles' || S.G.areas[a].home === (place === 'here' ? home : +place);
  const spot = a => a === hereNow ? 'You Are Here' : areaOpen(a) ? 'Within Reach' : 'Not Open Yet', hereNow = S.live.data && Object.keys(S.G.areas).find(a => S.G.areas[a].mid === S.live.data.area);
  // who gives them and where they stand is the same in every game, so it is never hidden
  const there = only === 'done' ? [] : S.G.moogles.filter(a => inZone(a) && (only !== 'open' || areaOpen(a)) && w.every(x => areaName(a).toLowerCase().includes(x))).sort((a, b) => (b === hereNow) - (a === hereNow) || areaOpen(b) - areaOpen(a) || visited(b) - visited(a)), near = there.filter(areaOpen).length;
  const list = there.length ? `<li class="zone"><h3>Moogles Who Give Hints<span>${there.length === 1 ? '1 Moogle' : `${there.length} Moogles`}, ${near} Within Reach</span></h3><p class="dim">Any of them tells you every Hint you have earned.</p></li>` + there.map(a => `<li class="clue ${areaOpen(a) ? 'open' : 'locked'}"><span class="tick moogle" aria-hidden="true"></span><button class="line" data-key="moogle:${a}" data-act="moogle:${a}" ${at.kind === 'dot' && at.id.area === a && at.id.npc?.hints || page === 'area:' + a && picked === 'moogle:' + a ? 'aria-current="true"' : ''}><span></span><span class="nm">${esc(S.G.areas[a].name)}</span><span class="ps">${esc(S.G.regions[S.G.areas[a].home].name)}</span><em>${spot(a)}</em></button></li>`).join('') : '';
  const none = !all.length ? 'No Hints yet. The Moogles below give you one for every award in the Sky Pirate\u2019s Den, and five for the Dusty Letter. Talk to one and choose \u201cCheck your Hints\u201d. What they said appears here by itself.' : words ? 'Nothing matches that filter.' : only === 'done' ? 'Nothing ticked off yet.' : only === 'open' ? 'None of the Hints is within reach right now.' : 'Nothing left to get here.';
  ul.innerHTML = (place === 'moogles' ? '' : shown.map(([z, l, rows]) => `<li class="zone"><h3>${esc(zoneName(z))}<span class="${left(l) ? '' : 'full'}">${left(l) ? `${left(l)} to Get` : 'All Done'}</span></h3></li>` + [...rows].sort((a, b) => order[a.status] - order[b.status]).map(h =>
    `<li class="clue ${h.status} ${h.heard ? '' : 'unheard'}"><button class="tick" ${h.auto ? 'disabled' : `data-act="told:${h.key}"`} aria-pressed="${h.status === 'done'}" aria-label="${h.status === 'done' ? 'Got It' : 'Tick Off'}: ${esc(whatName(h))}" title="${h.auto ? 'Got It' : h.status === 'done' ? 'Not Done After All' : h.status === 'locked' ? 'You cannot get here yet. Click to tick it off anyway' : 'Click to Tick It Off'}"></button>` +
    `<button class="line" data-key="${h.key}" ${clueGo(h) ? `data-go="${esc(clueGo(h))}"` : ''} ${here(h) ? 'aria-current="true"' : ''}>${h.item ? icon(h.item, 26) : '<span></span>'}<span class="nm">${esc(whatName(h))}</span><span class="ps" title="${esc(h.text)}">${esc(clueWhere(h))}</span><em ${h.heard ? '' : 'title="No Moogle has told you this yet"'}>${h.heard ? '' : 'Not Heard: '}Hint ${h.n}</em></button></li>`).join('')).join('')
    || (words && there.length ? '' : `<li class="empty">${none}</li>`)) + list;
}
