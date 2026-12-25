// What an enemy is like: the elements it is weak to, what does not work on it, what its attack does, and what else it can do.
import { S, had, foeAt, esc } from './store.js';
import { effect, mark } from './effects.js';
import { moveOf, rangeOf, areaOf } from './moves.js';
import { isOn } from './switches.js';

const ELEMENTS = ['Fire', 'Lightning', 'Ice', 'Earth', 'Water', 'Wind', 'Holy', 'Dark'], KEYS = ['absorb', 'half', 'immune', 'weak', 'boost'];
const FOR_SHOW = new Set(['HP Critical', 'Libra', 'X-Zone', 'Lure', 'Bubble', 'Protect', 'Shell', 'Haste', 'Bravery', 'Faith', 'Reflect', 'Invisible', 'Regen', 'Float']); // nobody tries to give these to an enemy
const bits = (n, names) => names.filter((_, i) => n >>> i & 1), LIBRA = '4013';
export const arm = id => id && (S.seed.equipment?.[id] || S.G.arms[id] || S.G.items[id]?.stats) || null;
export const natureShown = () => !isOn('libra') || had(LIBRA) > 0;

const cache = new Map(); let at = '';
export function nature(a, u) { // everything about one enemy of an area
  if (at !== `${S.run}|${S.seedInfo.rev}`) { cache.clear(); at = `${S.run}|${S.seedInfo.rev}`; }
  const key = a + '|' + u.u + '|' + (u.s || 0);
  if (cache.has(key)) return cache.get(key);
  const f = foeAt(a, u), st = u.s ? S.G.states[u.s - 1] : [0, 0, 0], o = Object.fromEntries(KEYS.map((k, i) => [k, bits(f.el?.[i] || 0, ELEMENTS)])), w = arm(f.arm);
  Object.assign(o, { safe: bits(st[0], S.G.statuses).filter(n => !FOR_SHOW.has(n)), always: bits(st[1], S.G.statuses), some: bits(st[2], S.G.statuses), traits: st.slice(3).map(n => S.G.augments[n]).filter(t => t?.text) });
  o.hits = w && (w.onhit?.length || w.elem?.length) ? { on: w.onhit || [], hit: w.hit, elem: w.elem || [] } : null;
  const seen = new Set();
  o.moves = (f.moves || []).map(moveOf).filter(m => m?.name && m.name !== 'Attack' && !/NOT USED/i.test(m.name) && !seen.has(m.name) && seen.add(m.name));
  o.air = !!f.air;
  cache.set(key, o);
  return o;
}
const whole = (l, k) => [...new Set(l.flatMap(n => n[k]))], every = (l, k, x) => l.every(n => n[k].includes(x));
const chips = (l, k) => whole(l, k).map(x => every(l, k, x) ? effect(x, null, 22) : `<span title="Only Some of Them">${effect(x, null, 22)}</span>`).join('');
const does = m => { // an ability in a few words
  const st = m.st?.length ? `${m.off ? 'takes away' : 'causes'} ${m.st.join(', ')}${(m.st && m.chance) && m.chance < 100 ? ` (${m.chance}%)` : ''}` : '';
  return [m.el?.join(' and '), st, m.wide ? rangeOf(m) + (areaOf(m) ? ` ${areaOf(m)}` : '') : ''].filter(Boolean).join(', ');
};
// the same rows in the same order as on the page of a weapon, also when there is nothing in them, so that nothing moves from page to page: [name, what it means]
const ROWS = { elem: ['Element', 'The element of its attacks.'], hit: ['On Hit', 'Status effects its attacks can cause, and the chance.'], boost: ['Boost', 'Its attacks with this element deal more damage.'], absorb: ['Absorb', 'Damage of this element heals it.'], immune: ['Immune', 'This element or status effect does nothing to it.'], half: ['Half Damage', 'It takes half the damage of this element.'], weak: ['Weak', 'It takes more damage of this element.'], always: ['Always Has', 'It has these status effects from the start.'], some: ['At Times Has', 'Only some of them have these status effects from the start.'] };
export const natureTerms = () => Object.values(ROWS);
const about = groups => groups.filter(g => foeAt(g.a, g.u)).map(g => nature(g.a, g.u)); // groups: [{ a, u }]
const once = (l, name) => [...new Map(l.map(x => [x[name], x])).values()];
export function natureBox(groups) { // elements and status effects in one box
  const l = about(groups), shown = natureShown(), hits = l.map(n => n.hits).filter(Boolean), one = hits.find(h => h.on.length), pics = (l, chance) => [...new Set(l)].map(x => effect(x, chance, 22)).join('');
  const inside = k => k === 'elem' ? pics(hits.flatMap(h => h.elem)) : k === 'hit' ? pics(hits.flatMap(h => h.on), one?.hit) : k === 'immune' ? chips(l, k) + chips(l, 'safe') : chips(l, k);
  return l.length ? `<dl class="effects">${Object.entries(ROWS).map(([k, [name, tip]]) => { const c = shown && inside(k), none = c ? '' : ' class="none"', many = c && c.split('class="fx ').length > 7 ? ' class="many"' : ''; return `<dt title="${esc(tip)}"${none}>${name}</dt><dd${none || many}>${shown ? c || 'None' : '?'}</dd>`; }).join('')}</dl>` : '';
}
export function natureRest(groups, sec) { // what else it can do
  const l = about(groups); if (!l.length) return '';
  if (!natureShown()) return '<p class="dim">Its elements and abilities appear here once you have the Technick Libra. You can change that in Options.</p>';
  const part = (title, l, line) => sec(title, l.length ? `<ul class="moves">${l.map(line).join('')}</ul>` : '<p class="dim">None</p>');
  return part('Other Abilities', once(l.flatMap(n => n.moves), 'name'), m => { const t = does(m); return `<li><b>${esc(m.name)}</b>${t ? `<span>${(m.el || []).concat(m.st || []).map(x => mark(x, 18)).join('')} ${esc(t)}</span>` : ''}</li>`; })
    + part('Passives', once(l.flatMap(n => n.traits), 'name'), t => `<li><b>${esc(t.name)}</b><span>${esc(t.text)}</span></li>`);
}
export function weakTo(groups) { // for the list: small pictures
  if (!natureShown()) return '';
  const l = groups.filter(g => foeAt(g.a, g.u)).map(g => nature(g.a, g.u)), part = (k, w) => { const x = whole(l, k); return x.length ? `<span title="${esc(`${w}: ${x.join(', ')}`)}">${w} ${x.map(e => mark(e, 17)).join('')}</span>` : ''; };
  return [part('weak', 'Weak'), part('absorb', 'Absorbs'), part('immune', 'Immune')].join('');
}
export const weakWords = groups => { const l = groups.filter(g => foeAt(g.a, g.u)).map(g => nature(g.a, g.u)); return whole(l, 'weak').map(x => `Weak: ${x}`).concat(whole(l, 'absorb').map(x => `Absorb: ${x}`)); };
