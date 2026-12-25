// Treasures, area by area: which ones are open already, which ones can be reached, and how many are left.
// Only those that can be opened once: the others come back, so there is nothing to tick off.
import { S, isDone, chestsOf, chestOpened, chestNeed, chestKey, wayTo, areaOpen, visited, homeNow, hereNow, missing, openWorld, esc } from './store.js';
import { check, req } from './logic.js';
import { glints } from './glints.js';
import { areaName } from './words.js';

// what is inside
export const gilText = (c, armlet = 0) => `${c.vary ?? 1 ? 'Up to ' : ''}${c.gil[armlet].toLocaleString('en-US')} gil`;
export const things = l => [...new Set(l)].filter(i => S.G.items[i]);
export const contents = c => [...(c.gilChance < 100 ? things(c.items).map(i => S.G.items[i].name) : []), ...(c.gilChance ? [gilText(c)] : [])].join(' or ') || 'Nothing';
// the same as a list, and what only a wearer of the Diamond Armlet gets. Just more gil is not worth a line
export const insides = c => ({ items: c.gilChance < 100 ? things(c.items) : [], gil: c.gilChance ? gilText(c) : '', armlet: c.gilChance < 100 ? things(c.rare).filter(i => !c.items.includes(i)) : [] });
export const inArea = a => chestsOf(a).map((c, i) => ({ a, i, c, status: chestOpened(a, c) ? 'done' : chestNeed(a, c) ? 'open' : 'locked' })).filter(t => t.c.flag !== 255);
// the game says it is open, so there is nothing to tick by hand
export const seenOpen = (a, c) => S.P.chests[chestKey(a, c)] === 2 || !S.P.chests[chestKey(a, c)] && !!chestOpened(a, c);
const SAY = { done: 'opened', open: 'Not Opened Yet', locked: 'Cannot Be Reached Yet' };
export const pips = (l, click) => `<span class="pips">${l.map((t, n) => { const say = `Treasure ${n + 1}: ${SAY[t.status]}`; return click ? `<button class="pip ${t.status}" data-go="chest:${t.a}:${t.i}" title="${say}" aria-label="${say}"></button>` : `<i class="pip ${t.status}" title="${say}"></i>`; }).join('')}</span>`;
export const tally = l => { const left = l.filter(t => t.status !== 'done').length; return left ? l.length > 1 ? `${left} of ${l.length} Left` : '1 Left' : l.length > 1 ? `All ${l.length} Opened` : 'Opened'; };

const SKY = 'sky', zoneOf = e => e.home ?? SKY, zoneName = id => id === SKY ? 'Skyferry' : S.G.regions[id].name; // the airship is in no region
function row(a, l) {
  const e = S.G.areas[a], left = l.filter(t => t.status !== 'done'), shut = left.filter(t => t.status === 'locked'), needs = shut.length ? missing(e.chestReq?.[shut[0].c.off] ?? wayTo(a)) : '';
  return { key: 't:' + a, a, go: 'area:' + a, region: zoneOf(e), text: e.name || 'Unnamed Place', place: zoneName(zoneOf(e)), status: !left.length ? 'done' : shut.length < left.length ? 'open' : 'locked', l, left: left.length, needs: needs || (shut.length ? 'a Part of the Story' : ''), shut: shut.length };
}
export function tallyHere(l) { // as a sentence
  const left = l.filter(t => t.status !== 'done').length, n = l.length;
  return left ? n > 1 ? `${left} of ${n} Treasures Left` : '1 Treasure Left' : n > 1 ? `All ${n} Treasures Opened` : 'The Treasure Here Is Opened';
}
function trials() { // they are no areas of the app's map; ten stages open at a time
  const all = (S.seed.treasures || []).filter(k => k.startsWith('trial')), out = [];
  for (let n = 0; n < 10 && all.length; n++) {
    const l = all.filter(k => Math.ceil(parseInt(k.slice(5)) / 10) === n + 1), need = `I(2119|${n + 1})`, left = l.filter(k => !S.P.chests[k]).length, ok = check(req(need), S.w), c = S.G.checks.find(c => c.traits.includes(`Trial${n + 1}0`));
    out.push({ key: 't:trial' + n, go: c ? 'check:' + c.id : 'home:', text: `Stages ${n * 10 + 1} to ${n * 10 + 10}`, place: 'Trials', status: !left ? 'done' : ok ? 'open' : 'locked', n: l.length, left, needs: ok ? '' : missing(need), shut: ok ? 0 : left });
  }
  return out;
}
const BURIED = ['906E', '906F', '9057', '9070', '9059']; // what the chocobo at the Outpost hid; in the lists these are rewards of a quest
function lying() { // what glitters on the ground, and does not come back
  const out = new Map(), add = (id, a, name, done) => { const open = areaOpen(a); if (!out.has(id)) out.set(id, { key: 't:glint' + id, a, go: S.G.checkById[id] ? 'check:' + id : 'area:' + a, text: name, place: areaName(a), region: zoneOf(S.G.areas[a]), status: done ? 'done' : open ? 'open' : 'locked', n: 1, left: +!done, needs: done || open ? '' : missing(wayTo(a)), shut: 0, word: done ? 'Picked Up' : 'Not Picked Up Yet' }); };
  for (const g of glints()) if (!g.again) add(g.id, g.a, g.name, g.done());
  BURIED.map(id => S.G.checkById[id]).filter(c => c && !c.absent).forEach((c, i) => add(c.id, c.spot.area, `Mysterious Glint ${i + 1}`, isDone(c)));
  return [...out.values()].sort((a, b) => a.place.localeCompare(b.place));
}
let made = null, zones = [];
export function treasureZones() { // where you are first
  if (made === S.w) return zones;
  made = S.w;
  const by = new Map(), home = homeNow(), here = hereNow();
  for (const [a, e] of Object.entries(S.G.areas)) { const l = inArea(a), z = zoneOf(e); if (l.length) by.set(z, [...by.get(z) || [], row(a, l)]); }
  zones = [...by].map(([id, rows]) => ({ id, name: zoneName(id), rows: rows.sort((a, b) => (b.a === here) - (a.a === here)) })).sort((a, b) => (b.id === home) - (a.id === home) || a.name.localeCompare(b.name));
  const t = openWorld() ? trials() : [];
  if (t.length) zones.push({ id: 'trials', name: 'Trials', rows: t });
  const shiny = lying();
  if (shiny.length) zones.push({ id: 'shiny', name: 'Shiny Spots on the Ground', rows: shiny });
  for (const z of zones) { z.total = z.rows.reduce((n, r) => n + (r.l?.length ?? r.n), 0); z.left = z.rows.reduce((n, r) => n + r.left, 0); }
  return zones;
}
export const treasureCount = () => treasureZones().reduce(([d, n], z) => [d + z.total - z.left, n + z.total], [0, 0]);
// what to go for next: where you are, then the rest of this region, then places you have been to
export function nextTreasures() {
  const here = hereNow(), home = homeNow(), rank = r => r.a === here ? 0 : r.region === home ? 1 : r.a && visited(r.a) ? 2 : 3;
  return treasureZones().flatMap(z => z.rows).filter(r => r.status === 'open').sort((a, b) => rank(a) - rank(b));
}
export function treasureLine(r, sel, region) {
  const here = r.a && r.a === hereNow(), total = r.l?.length ?? r.n;
  const state = r.word && r.status !== 'locked' ? r.word : r.status === 'done' ? r.l ? tally(r.l) : `All ${total} Opened` : r.status === 'locked' ? `<small>Needs</small> ${esc(r.needs)}` : `${total > 1 ? `${r.left} of ${total}` : 1} Left${r.shut ? `<small>${r.shut} Need${r.shut > 1 ? '' : 's'} ${esc(r.needs)}</small>` : ''}`;
  return `<li class="clue whole hoard ${r.status}"><button class="line step" data-go="${r.go}" ${r.go === sel ? 'aria-current="true"' : ''}><span class="nm">${esc(r.text)}${here ? ' <small>You Are Here</small>' : region ? ` <small>${esc(r.place)}</small>` : ''}</span>${r.l ? pips(r.l) : r.word ? `<span class="pips">${esc(r.place)}</span>` : `<span class="pips">${total - r.left} of ${total} Opened</span>`}<em>${state}</em></button></li>`;
}
