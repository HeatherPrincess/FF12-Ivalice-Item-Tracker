// The pages of crystals, landing places of the Strahl, special or closed ways, and things on the ground; and what of it an area has.
import { S, had, countNow, visited, openWorld, prizes, esc } from './store.js';
import { link, areaName } from './words.js';
import { openWay, stepText, side } from './travel.js';
import { glintsIn } from './glints.js';
import { cap } from './caps.js';

const bare = n => n.replace('*', ''), T = () => S.G.travel, plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const place = (a, note, cls = '') => `<button class="place ${cls}" data-go="area:${a}"><span>${esc(areaName(a))}</span><em>${esc(cap(note))}</em></button>`;
// a destination of the crystals, first by its name in the menu of the game
const gate = (a, note) => T().menu?.[a] ? `<button class="place two" data-go="area:${a}"><span>${esc(T().menu[a])}<small>${esc(areaName(a))}</small></span><em>${esc(cap(note))}</em></button>` : place(a, note);
const byName = l => l.sort((a, b) => areaName(a).localeCompare(areaName(b)));

export function crystalPage(d, { h, sec, list }) {
  const at = link('area', d.area, areaName(d.area)), gates = T().gates;
  if (!d.gate) return h('Save Crystal', at) + '<p>Touch it to save. It also heals everybody.</p>';
  const mine = had(gates[d.area]), called = a => T().menu?.[a] || areaName(a), all = Object.keys(gates).filter(a => a !== d.area).sort((a, b) => called(a).localeCompare(called(b))), known = all.filter(a => had(gates[a])), stones = countNow('2000');
  return h('Orange Crystal', at) + `<p>Touch it to save and heal, or to Teleport to any other Orange Crystal you have touched before. Each jump takes one ${link('item', '2000', 'Teleport Stone')}. You have ${stones || 'none'}.</p>${mine ? '' : '<p class="note">You have not touched this one yet. Touch it once, then you can come back here from every other one.</p>'}`
    + sec('You Can Teleport To', list(known.map(a => gate(a, ''))) || '<p class="dim">Nowhere yet. Orange Crystals appear here once you have touched them.</p>')
    + sec('Not Touched Yet', list(all.filter(a => !had(gates[a])).map(a => gate(a, visited(a) ? 'You Were There' : ''))));
}
export function strahlPage(d, { h, sec, list }) {
  const l = T().anchors, n = countNow('2118'), all = byName(Object.keys(l).filter(a => a !== d.area)), keys = a => Math.max(l[a][0], l[d.area]?.[0] || 1);
  const lead = openWorld() ? `<p>Touch it to fly with the Strahl. It takes ${link('item', '2118', 'Systems Access Keys')}: you have ${n || 'none'}, and this place needs ${l[d.area]?.[0] || 1}.</p>` : '<p>The Strahl lands here. The story decides when you can fly with it.</p>';
  if (!openWorld()) return h('Strahl Anchor', link('area', d.area, areaName(d.area))) + lead + sec('It Also Lands At', list(all.map(a => place(a, ''))));
  return h('Strahl Anchor', link('area', d.area, areaName(d.area))) + lead + sec('You Can Fly To', list(all.filter(a => keys(a) <= n).map(a => place(a, visited(a) ? '' : 'Not Visited Yet'))) || '<p class="dim">Nowhere yet.</p>')
    + sec('With More Keys', list(all.filter(a => keys(a) > n).map(a => place(a, plural(keys(a), 'Key')))));
}
const wayWords = w => stepText({ f: w[0], t: w[1], kind: w[2], at: null, words: w[5] || '' });
export function roadPage(d, { h, sec, list, wayIn }) {
  const w = d.way, to = bare(w[1]), shut = openWay(w) === false;
  if (w[2] === 'inside') { // it stands in the middle of an area
    const more = [...new Set(T().ways.filter(x => [w[0], w[1]].includes(x[0]) && x[0].endsWith('*') && bare(x[1]) !== d.area).map(x => bare(x[1])))];
    return h(shut ? 'One Part of This Area Is Closed Off' : 'The Way Is Open', `In ${link('area', d.area, areaName(d.area))}`) + `<p class="${shut ? 'bad' : ''}">${esc(shut ? w[7] || 'This way is not open yet' : 'You can walk through here now')}.</p>` + (shut && wayIn(w[6] || '') ? sec('What You Still Need', wayIn(w[6])) : '') + (more.length ? sec('The Other Part Leads To', list(more.map(x => place(x, visited(x) ? '' : 'Not Visited Yet')))) : '');
  }
  return h(shut ? `The Way to ${S.G.areas[to].name} Is Closed` : `Way to ${S.G.areas[to].name}`, `From ${link('area', d.area, areaName(d.area))}`) + (shut ? `<p class="bad">${esc(w[7] || 'This way is not open yet')}.</p>${wayIn(w[6] || '') ? sec('What You Still Need', wayIn(w[6])) : ''}` : `<p>${esc(wayWords(w))}.</p>`) + sec('Leads To', list([place(to, visited(to) ? '' : 'Not Visited Yet')]));
}
export function glintPage(d, { h, sec, list, itemRow, secret, btn }) {
  const g = d.glint, p = !g.gift.item && prizes()?.[g.id], got = g.done();
  const what = () => list(g.gift.item ? [itemRow(g.gift.item)] : p ? [...p.items.map(([i, n]) => itemRow(i, n)), ...(p.gil ? [`<span class="item"><span>${p.gil} gil</span></span>`] : [])] : []) || '<p class="dim">Nothing is known about it.</p>';
  return h(g.name, link('area', d.area, areaName(d.area))) + `<p>${esc(g.how)}.${g.again ? ' It comes back when you return here later.' : got ? ' You have it already.' : ' There is only this one.'}</p>${g.gift.item || got ? '' : ''}` + sec('What It Gives', got ? what() : secret('glint:' + g.id, 'Show What It Gives', what));
}
const Say = (t, note) => `<span class="place still"><span>${t}</span><em>${esc(cap(note))}</em></span>`;
export function aroundHere(a, { sec, list }) { // everything in an area that takes one somewhere else
  const t = T(), out = [];
  if (t.crystals[a]) out.push(Say(t.gates[a] ? 'Orange Crystal' : 'Save Crystal', t.gates[a] ? had(t.gates[a]) ? 'You Can Teleport Here' : 'Not Touched Yet' : ''));
  if (t.anchors[a]) out.push(Say(t.ports[a] ? 'Private Airships: The Strahl' : 'Strahl Anchor', openWorld() ? `Needs ${plural(t.anchors[a][0], 'key')}` : ''));
  if (t.ports[a]) for (const f of t.flights) if (f.includes(a)) { const b = f.find(x => x !== a); out.push(place(b, 'by Skyferry' + (openWorld() && !(had(t.ports[a]) && had(t.ports[b])) ? ', Aeropass Missing' : ''))); }
  for (const w of t.ways) if (w[2] === 'inside' && w[0] === a && openWay(w) === false) out.push(`<button class="place two closed" data-go="bar:${a}"><span>One Part of This Area Is Closed Off<small>${esc(w[7] || '')}.</small></span></button>`);
  for (const g of glintsIn(a)) out.push(Say(esc(g.name), g.done() ? 'taken' : g.again ? 'Comes Back' : g.spots[0] ? `in the ${side(a, g.spots[0]) || 'area'}` : ''));
  return sec('Also Here', list(out));
}
export function leadsTo(a, exits) { // the places next to an area, and what to do or what is missing where it is no plain exit
  const ways = T().ways.filter(w => bare(w[0]) === a && w[2] !== 'inside' && bare(w[1]) !== a && S.G.areas[bare(w[1])]);
  const real = to => !S.G.areas[to].name.includes('/'); // the rooms of the game's films have no name
  return [...new Set([...exits, ...ways.map(w => bare(w[1]))])].filter(real).map(to => {
    const l = ways.filter(w => bare(w[1]) === to), open = l.filter(w => openWay(w) !== false), shut = l.length && !open.length, words = shut ? `Closed. ${l[0][7] || 'This way is not open yet'}` : open.length && open.every(w => w[5]) ? wayWords(open[0]) : '';
    return `<button class="place ${words ? 'two' : ''} ${shut ? 'closed' : ''}" data-go="area:${to}"><span>${esc(areaName(to))}${words ? `<small>${esc(words)}.</small>` : ''}</span></button>`;
  });
}
