// The Enemies tab, second part: every fight that is fought once, which of them are won, and what they carry.
import { S, beaten, bosses, fight, patch, waysOf, esc } from './store.js';
import { showing } from './panel.js';
import { areaName, bossKnown, bossName, levelOf } from './words.js';
import { tick, refreshTicks } from './switches.js';
import { foeTabs, showLoot } from './enemies.js';
import { missingLoot, helps } from './bazaar.js';

const REAL = ['story', 'esper', 'optional'];
const KINDS = [['All Bosses', REAL], ['Story Bosses', ['story']], ['Espers', ['esper']], ['Optional Bosses', ['optional']], ['Hunts', ['hunt']], ['Rare Game', ['rare']]];
const STATES = [['', 'All'], ['open', 'Still to Beat'], ['done', 'Defeated']];
const root = document.getElementById('boss-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), ul = root.querySelector('.list');
let kind = 0, only = '', words = '';

head.innerHTML = `${foeTabs('bosses')}<input class="narrow" type="search" aria-label="Filter This List" autocomplete="off"><div class="types states" role="group" aria-label="Show">${STATES.map(([k, n]) => `<button data-only="${k}">${n}</button>`).join('')}</div><p></p>
  <div class="checks">${tick('foeloot')}${tick('middle')}${tick('allbosses')}</div>`;
nav.onclick = e => { const b = e.target.closest('button'); if (b) { kind = +b.dataset.kind; renderBosses(); ul.scrollTop = 0; } };
head.addEventListener('input', e => { if (e.target.matches('.narrow')) { words = e.target.value; renderBosses(); } });
head.addEventListener('click', e => { const b = e.target.closest('[data-only]'); if (b) { only = b.dataset.only; renderBosses(); ul.scrollTop = 0; } });

export function renderBosses() {
  if (!S.P) return;
  const count = l => `${l.filter(beaten).length}/${l.length}`;
  nav.innerHTML = KINDS.map(([n, k], i) => `<button data-kind="${i}" ${i === kind ? 'aria-current="true"' : ''}><span>${n}</span><b>${count(bosses(...k))}</b></button>`).join('');
  const all = bosses(...KINDS[kind][1]), w = words.toLowerCase().split(/\s+/).filter(Boolean), sel = showing().kind === 'boss' ? showing().id : null;
  refreshTicks(head);
  head.querySelector('p').textContent = `${all.filter(beaten).length} of ${all.length} Defeated`;
  head.querySelectorAll('[data-only]').forEach(b => b.setAttribute('aria-pressed', b.dataset.only === only));
  const loot = showLoot(), lack = helps() ? missingLoot() : new Map(), nameOf = i => S.G.items[i]?.name;
  head.querySelector('.narrow').placeholder = loot ? 'Filter by Name, Place or Item' : 'Filter by Name or Place';
  const rows = all.map(b => { const r = { b, name: bossName(b), place: areaName(b.area), ...fight(b) }, ids = bossKnown(b) ? [...new Set((b.units || []).flatMap(u => waysOf(b.area, u).map(x => x[1])))] : [];
    return { ...r, things: loot ? ids.map(nameOf).filter(Boolean) : [], farm: r.status === 'done' ? [] : ids.filter(i => lack.has(i)).map(nameOf) }; })
    .filter(r => (!only || (only === 'done') === (r.status === 'done')) && w.every(x => [r.name, r.place, ...r.things].join('\n').toLowerCase().includes(x)));
  ul.innerHTML = rows.map(({ b, name, place, status, things, farm }) => `<li><button class="line fight todo ${status}" data-go="boss:${b.id}" ${b.id === sel ? 'aria-current="true"' : ''}><i></i><span class="nm">${esc(name)}</span><span class="ps" title="${esc(place)}">${esc(place)}</span><em>${bossKnown(b) ? `Level ${levelOf(b.units)}` : ''}</em><b>${status === 'done' ? 'Defeated' : ''}</b>${things.length ? `<small>${esc(things.join(', '))}</small>` : ''}${farm.length ? `<small class="farm">For the Bazaar: ${esc(farm.join(', '))}</small>` : ''}</button></li>`).join('')
    || `<li class="empty">${words ? 'Nothing matches that filter.' : only === 'done' ? 'None defeated yet. They appear here by themselves while the game is running.' : 'All of them are defeated.'}</li>`;
}
export const toggleBeaten = id => patch([S.P.beaten.includes(id) ? 'remove' : 'add', 'beaten', id]);
