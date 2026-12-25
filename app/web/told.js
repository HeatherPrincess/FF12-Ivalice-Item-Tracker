// What the moogles have told so far. Each hint is a key item in the game; its lines say "<where> has <what>", more or less exactly,
// depending on the settings of the seed.
import { cap } from './caps.js';
import { S, had, isDone, prizes, chestsOf, chestOpened, placeOpen, chestNeed, openWorld } from './store.js';
import { req, check as met } from './logic.js';
import { isOn } from './switches.js';

const FIRST = 0x8100;
const holds = n => had((FIRST + n).toString(16).toUpperCase()) > 0;
const ability = i => i.cat === 'Ability', key = i => i.cat === 'Key', chop = i => i.id === '2112' || i.id === '2113', orb = i => i.id === '2116';
const KINDS = { // what a vague hint calls it -> what we call it, and which items it can be
  'a Writ of Transit': ['Writ of Transit', i => i.id === '8070'], 'the Writ of Transit': ['Writ of Transit', i => i.id === '8070'], 'a Chop': ['A Chop', chop], 'a Black Orb': ['A Black Orb', orb],
  'an Ability': ['An Ability', ability], Other: ['Something Else', () => true],
};
const kindOf = t => KINDS[t] || (/^\?+$/.test(t) ? ['Something Worth Getting', i => key(i) || ability(i) || chop(i) || orb(i) || i.cat === 'Esper' || i.cat === 'Board'] : /Key Item|Trophy/.test(t) ? [cap(t.toLowerCase()), i => key(i) || i.cat === 'Loot'] : null);

export const hasHints = () => openWorld() && !!S.seed.hints;
export const heard = () => S.seed.hints.reduce((n, _, i) => n + holds(i), 0);
// hints the player has earned but not picked up from a moogle yet
export const waiting = () => hasHints() && S.live.data ? Math.max(0, Math.min(S.live.data.hints || 0, S.seed.hints.length) - heard()) : 0;

function spotOf(text) { // the place a hint speaks of
  const { G } = S, c = G.checkByName[text];
  if (c) return { check: c, region: c.place };
  const l = G.spots[text];
  if (l) return { chests: l, area: G.areas[l[0][0]] ? l[0][0] : null, region: G.areas[l[0][0]]?.home ?? null };
  if (G.places[text]) return { place: text, region: G.regions.find(r => r.name === G.places[text].zone)?.id ?? null };
  return null;
}
function read(text) { // both halves can contain " has "
  for (let k = text.lastIndexOf(' has '); k > 0; k = text.lastIndexOf(' has ', k - 1)) { const spot = spotOf(text.slice(0, k)); if (spot) return { spot, what: text.slice(k + 5) }; }
  const k = text.lastIndexOf(' has ');
  return { spot: { name: text.slice(0, k), region: null }, what: text.slice(k + 5) };
}
// everywhere in this seed the line can mean; only used to notice when it is done, never shown
function candidates(spot, fits) {
  const { G } = S, pz = prizes(), out = [], some = l => l.some(i => G.items[i] && fits(G.items[i]));
  if (spot.check) return [() => isDone(spot.check)];
  if (!spot.chests && !spot.place) { const l = Object.values(G.items).filter(fits); return l.length === 1 && ability(l[0]) ? [() => had(l[0].id)] : []; } // what someone joins with: magicks and technicks exist once, so having it is proof
  const inPlace = spot.place ? Object.keys(G.spots).filter(n => n.startsWith(spot.place + ' - ')).flatMap(n => G.spots[n]) : spot.chests || [];
  if (spot.place && pz) for (const c of G.checks) if (c.told.startsWith(spot.place + ' - ') && some((pz[c.id]?.items || []).map(x => x[0]))) out.push(() => isDone(c));
  for (const [a, from, n] of inPlace) if (G.areas[a]) for (const c of chestsOf(a).slice(from, from + n)) if (some(c.items)) out.push(() => chestOpened(a, c));
  return out;
}
let made = null, lines = [], seen = null, done = null, every = null;
function prepare() {
  if (made === S.seed) return;
  made = S.seed; lines = [];
  const same = new Map(); // the same words can stand for several things
  S.seed.hints.forEach((l, n) => l.forEach((text, i) => {
    const { spot, what } = read(text), named = Object.values(S.G.items).filter(i => i.name === what), kind = named.length ? null : kindOf(what), fits = named.length ? x => x.name === what : kind ? kind[1] : () => false; // five key items share their name with gear
    const rank = same.get(text) || 0;
    same.set(text, rank + 1);
    const item = named.find(x => x.cat === 'Key') || named[0] || null;
    lines.push({ key: `${n + 1}:${i + 1}`, n: n + 1, text, ...spot, item, kind: item ? '' : kind ? kind[0] : what, rank, at: candidates(spot, fits) });
  }));
}
const reach = h => h.check ? met(req(h.check.req), S.w) : h.chests ? h.chests.some(([a, from, n]) => S.G.areas[a] && chestsOf(a).slice(from, from + n).some(c => chestNeed(a, c))) : h.place ? placeOpen(h.place) : true;
// every line heard so far, with what became of it; or all there are in this seed
export function told(all) {
  if (!hasHints()) return [];
  prepare();
  if (seen === S.w && done) return all ? every : done;
  seen = S.w;
  every = lines.map(h => {
    const auto = h.at.filter(f => f()).length > (h.check ? 0 : h.rank); // a reward gives everything at once
    return { ...h, auto, heard: holds(h.n - 1), status: auto || S.P.told.includes(h.key) ? 'done' : reach(h) ? 'open' : 'locked' };
  });
  done = every.filter(h => h.heard);
  return all ? every : done;
}
// are the moogles that give out hints marked on the map?
export const showMoogles = () => hasHints() && isOn('moogles');
export const toldAbout = id => told().filter(h => h.check?.id === id);
export const toldIn = a => told().filter(h => h.chests?.some(c => c[0] === a) || h.check?.where.some(w => w.area === a));
export const toldOf = id => told().filter(h => h.item && h.item.name === S.G.items[id].name);
export const whatName = h => h.item?.name || h.kind;
