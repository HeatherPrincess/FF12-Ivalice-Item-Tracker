// How things are named on screen without giving away what the player has not seen.
import { S, looking, visited, met, isDone, openWorld, beaten, areaOpen, esc, span } from './store.js';
import { waiting } from './told.js';
import { isOn } from './switches.js';

export function npcTitle(n, area) {
  if (visited(area) || n.shop != null && met(n.shop)) return n.name && n.generic && n.generic !== n.name && n.generic !== 'Merchant' ? `${n.name} (${n.generic})` : n.name || n.generic || 'Someone';
  return n.generic || 'Someone';
}
const tidy = s => s.replace(/^Hunt \d+: /, 'Hunt: ').replace(/^Hunt Club Reward/, 'Hunt Club Reward');
export function checkTitle(c) {
  if (c.hunt) return 'Hunt: ' + c.hunt;
  if (openWorld() || isDone(c)) return tidy(c.name);
  return `Something to Earn in ${c.spot ? S.G.areas[c.spot.area].name || c.area : c.area}`;
}
export const link = (kind, id, text, cls = '') => `<button class="link ${cls}" data-go="${kind}:${esc(id)}">${esc(text)}</button>`;
const text = (a, b) => a === b ? a.toLocaleString('en-US') : `${a.toLocaleString('en-US')}\u2013${b.toLocaleString('en-US')}`;
export const range = l => text(...l);
// levels and stats differ a little from fight to fight: the value in the middle, rounded up, or everything it can be
export const middle = () => isOn('middle');
// the same for several enemies or places: always one number (the user's wish), the whole range is the hover text wherever it is shown
export const half = l => { const [a, b] = span(l); return Math.ceil((a + b) / 2); };
export const several = l => { const [a, b] = span(l); return middle() ? half(l).toLocaleString('en-US') : range([a, b]); };
export const levelOf = units => several(units.map(u => [u.lv, u.lv + u.r]));
export const areaName = a => { const e = S.G.areas[a], r = S.G.regions[e.home]; return `${e.name || 'Unnamed Place'}${r ? `, ${r.name}` : a.startsWith('asp') ? ', Skyferry' : ''}`; };
// where a moogle's hint sends you, in our own words
const count = h => h.chests.reduce((n, c) => n + c[2], 0);
export function clueWhere(h) {
  if (h.check) return checkTitle(h.check);
  if (h.chests) return `${count(h) > 1 ? `One of ${count(h)} Treasures` : 'Treasure'} in ${h.area ? S.G.areas[h.area].name : h.text.split(' - ')[1].split(' Treasure Has ')[0]}`;
  return h.place ? `Somewhere in ${S.G.places[h.place].short}` : h.name.replace(/ Reward$/, '').replace('Starting Items', 'Starting Items');
}
export const clueGo = h => h.check ? `check:${h.check.id}` : h.area ? `area:${h.area}` : h.region != null ? `region:${h.region}` : h.item ? `item:${h.item.id}` : '';
export function waitingText(here) { // the moogles have something new to say
  const n = waiting(), at = S.G.moogles.filter(areaOpen).sort((a, b) => visited(b) - visited(a)).slice(0, 3);
  return n && here ? `<b>${n}</b> new Hint${n > 1 ? 's are' : ' is'} waiting for you here.` : n ? `<b>${n}</b> new Hint${n > 1 ? 's are' : ' is'} waiting. Talk to a map-selling Moogle, for example in ${at.map(a => link('area', a, areaName(a))).join(' or ')}.` : '';
}
// how long and when a playthrough was played
export const nounOf = () => S.P.mode === 'vanilla' ? 'Playthrough' : 'Seed';
export const halted = () => looking() ? `${nounOf()} Changed. Automatic Tracking Has Stopped.` : '';
export const playTime = s => s < 60 ? '' : s < 3600 ? `${Math.floor(s / 60)}\u00a0min` : `${Math.floor(s / 3600)}\u00a0h ${Math.floor(s % 3600 / 60)}\u00a0min`;
// all the time spent on a playthrough: more than the save says, as a defeat turns the clock of the save back
export const spent = (r = S.P) => Math.max((Array.isArray(r.spent) ? r.spent[0] : r.spent) || 0, r.clock);
export const inSave = (r = S.P) => playTime(spent(r)) !== playTime(r.clock) && playTime(r.clock); // only worth a word if it differs
export function dayOf(t) {
  if (!t) return '';
  const day = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), d = new Date(t * 1000), n = Math.round((day(new Date()) - day(d)) / 864e5);
  return n < 1 ? 'today' : n === 1 ? 'yesterday' : 'on ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
// Bosses keep their name to themselves until you have been where they are, unless you ask for all of them (the start of an Open World shows them)
export const showBosses = () => isOn('allbosses');
export const bossKnown = b => showBosses() || beaten(b) || visited(b.area);
export const bossName = b => bossKnown(b) || b.kind === 'hunt' ? b.name : { esper: 'Unknown Esper', rare: 'Unknown Rare Enemy' }[b.kind] || 'Unknown Boss';
export const BOSS_KIND = { story: 'Story Boss', esper: 'Esper', optional: 'Optional Boss', hunt: 'Hunt', rare: 'Rare Game' };
// what a merchant sells, sorted into kinds: [['Weapons', [item, ...]], ...]
const KINDS = [['Weapons', i => i.cat === 'Weapon'], ['Armor', i => i.cat === 'Armor'], ['Accessories', i => i.cat === 'Accessory'], ['Items', i => i.cat === 'Item'], ['Magicks', i => i.cat === 'Ability' && i.id[0] === '3'], ['Technicks', i => i.cat === 'Ability' && i.id[0] === '4'], ['Gambits', i => i.cat === 'Gambit'], ['Loot', i => i.cat === 'Loot'], ['Key Items', i => i.cat === 'Key'], ['Maps', i => i.cat === 'Map'], ['Other', () => true]]; // the last one takes whatever is left
export const kindName = i => KINDS.find(k => k[1](i))[0], KIND_NAMES = KINDS.map(k => k[0]);
export const goodsByKind = items => KIND_NAMES.map(n => [n, items.filter(i => kindName(i) === n)]).filter(k => k[1].length);
