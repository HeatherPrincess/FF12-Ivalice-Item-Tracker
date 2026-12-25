// Loads the game data and the player's progress, keeps them fresh, and answers questions about them.
import { solve, check, req, explain, waysFrom } from './logic.js';
import { PEOPLE, party } from './party.js';

let token = document.querySelector('meta[name=token]').content;
export const S = { G: null, seed: {}, P: null, run: '', runs: [], notice: null, lost: null, live: { state: 'off' }, seedInfo: {}, w: null, rev: -1, liveRev: -1, gameFolder: '', problem: '', online: true };
const listeners = [];
export const onChange = f => listeners.push(f);
const tell = () => { derive(); listeners.forEach(f => f()); };

const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const send = (u, body) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': token }, body: JSON.stringify(body) });
async function post(u, body) {
  const r = await send(u, body);
  if (r.status !== 403 || !token) return r; // the overlay has no token, so it can never change anything
  token = (await (await fetch('/')).text()).match(/name="token" content="(\w+)"/)?.[1] || token; // the app was started again while this window stayed open
  return send(u, body);
}

export async function init() {
  [S.G, S.shapes] = await Promise.all([get('/data/game.json'), get('/data/shapes.json')]);
  if (!S.G.places) throw new Error('the copy from before is still running');
  prepare();
  await loadSeed();
  await refresh(true);
  setInterval(() => refresh(false), 1000);
}
async function loadSeed() {
  const s = await get('/data/seed.json');
  S.seedInfo = s.info; S.seed = s;
  for (const l of [S.G.licenses, s.licenses || []]) l.forEach((x, n) => { x.id = n; });
  // area scripts name their enemies by position in a list; mods change who is at that position, or the script itself
  const fill = (a, u) => {
    u.first ??= u.name;
    u.was ??= [u.u, u.lv, u.r || 0];
    [u.u, u.lv, u.r] = S.seed.levels?.[a]?.[u.k] || u.was;
    if (!foeAt(a, u)) u.u = u.was[0];
    u.name = S.G.foeNames[foeAt(a, u).id] || u.first;
  };
  for (const [a, e] of Object.entries(S.G.areas)) for (const f of e.foes) for (const u of f.units) fill(a, u);
  for (const b of S.G.bosses) for (const u of b.units || []) fill(b.area, u);
  carriers = null;
}

async function refresh(force) {
  let r;
  try { r = await get('/api/state'); } catch { if (S.online) { S.online = false; tell(); } return; }
  const back = !S.online; S.online = true;
  if (S.pictures === false && r.pictures) return location.reload(); // they are there now
  S.pictures = r.pictures;
  if (r.seed.rev !== S.seedInfo.rev) await loadSeed();
  else if (!force && !back && r.progressRev === S.rev && r.live.rev === S.liveRev) return;
  if (r.progress) r.progress.finds ??= []; // pages are newer than the app until it is started again
  Object.assign(S, { P: r.progress, run: r.run, tracked: r.tracked ?? r.run, soon: r.soon, runs: r.runs || [], notice: r.notice, lost: r.lost, rev: r.progressRev, live: r.live, liveRev: r.live.rev, gameFolder: r.gameFolder, problem: r.problem || (r.pictures === false ? 'The app takes its pictures from your own game, which it has not found yet. Start the game once and they appear by themselves.' : '') });
  tell();
}

export async function patch(...changes) {
  const r = await post('/api/patch', { changes });
  if (!r.ok) throw new Error((await r.json()).error);
  await refresh(true);
}
// new, look, track, belongs, rename or delete; ok: seen that the app changed something by itself; restore: puts back what an earlier save took
export async function changeRun(what, id = '', name = '') {
  const r = await post('/api/run', { do: what, id, name });
  if (!r.ok) throw new Error((await r.json()).error);
  await refresh(true);
}
export async function request(u) { // has the app do something and tell the result
  const r = await post(u, {});
  if (!r.ok) throw new Error(u);
  return r.json();
}
export const looking = () => S.run !== S.tracked; // the player only looks at another playthrough: nothing is tracked or changed
export const runName = id => S.runs.find(r => r.id === id)?.name || '';

// ---------------------------------------------------------------- one-time preparation
export const byName = {};
export const hunts = {};

function prepare() {
  const { G } = S;
  for (const i of Object.values(G.items)) byName[i.name] ??= i;
  const regionByName = n => G.regions.find(r => r.name === G.places[n].zone)?.id ?? null;
  // some rooms exist twice, once for the story and once for later: both have the same drawing at the same spot of the map
  G.versions = {};
  for (const [id, base] of Object.entries(G.twins || {})) { const { region, x, y, layers } = G.areas[base]; Object.assign(G.areas[id], { region, x, y, layers, as: base }); (G.versions[base] ||= [base]).push(id); }
  const zone = {}; // for battlefields and houses that are not on the map but still belong to a place
  for (const n of [5, 3]) for (const [id, a] of Object.entries(G.areas)) if (a.region != null) zone[id.slice(0, n)] ??= a.region;
  zone.dgl_f = zone.dgl_g = G.regions.find(r => r.name === 'Pharos: Third Ascent').id; // reached by airship as well, so its door says Balfonheim
  for (const [id, a] of Object.entries(G.areas)) {
    a.id = id; const home = zone[id.slice(0, 5)] ?? zone[id.slice(0, 3)];
    if (a.region == null && a.doors) { a.doors.sort((p, q) => (G.areas[q[0]].region === home) - (G.areas[p[0]].region === home)); a.inside = G.areas[a.doors[0][0]].region; } // the door in its own region first
    a.home = a.region ?? home ?? a.inside ?? null;
  }
  const regionOf = a => G.areas[a]?.region ?? G.areas[a]?.inside;
  const family = r => G.regions[r].name.replace(/[:(].*/, '').trim(); // the parts of Pharos and Giruvegan count as one place
  for (const c of G.checks) {
    if (/^Hunt \d+: /.test(c.name)) { c.hunt = c.name.split(': ')[1]; hunts[c.hunt] = c; }
    // Scripts mention some rewards in more than one place. The Randomizer's own location decides; for hunts it is where the client stands.
    const named = regionByName(c.area), at = (c.where || []).filter(w => regionOf(w.area) != null);
    const right = named == null ? at : at.filter(w => family(regionOf(w.area)) === family(named));
    c.where = right.length || !c.hunt ? right : at;
    c.spot = c.where[0] || null;
    c.place = c.spot && !c.traits.includes('Chop') ? regionOf(c.spot.area) : named;
    c.told = `${c.area} - ${c.name} Reward`; // how the moogles' hints call it
    c.area = G.places[c.area].short;
  }
  const rightPlace = new Map(G.checks.map(c => [c.id, new Set(c.where.map(w => regionOf(w.area)))]));
  for (const [a, e] of Object.entries(G.areas)) for (const n of e.npcs) if (n.rewards) {
    n.rewards = n.rewards.filter(r => rightPlace.get(r)?.has(regionOf(a)));
    if (!n.rewards.length) delete n.rewards;
  }
  G.checkById = Object.fromEntries(G.checks.map(c => [c.id, c]));
  G.checkByName = Object.fromEntries(G.checks.map(c => [c.told, c]));
  for (const r of G.regions) {
    const parts = [...new Set(r.rooms.flatMap(a => G.areas[a].place || []))]; // a zone is open as soon as one part of it is
    r.req = !parts.length ? null : parts.some(p => G.places[p].free) ? '' : `OR(${parts.map(p => `I(${p})`).join('|')})`;
    r.checks = G.checks.filter(c => c.place === r.id);
  }
  // where each shop is
  for (const s of G.shops) s.at = [];
  for (const [id, a] of Object.entries(G.areas)) for (const n of a.npcs) if (n.shop != null && !G.shops[n.shop].at.includes(id)) G.shops[n.shop].at.push(id);
}

// ---------------------------------------------------------------- answers
export const setting = (k, standard) => S.P?.settings[k] ?? standard;
export const openWorld = () => S.P.mode === 'openworld';
export const randomized = () => S.P.mode !== 'vanilla';
export const had = id => Math.max(S.P.most[id] || 0, S.P.items[id] || 0);
export const countNow = id => S.live.data ? S.live.data.items[id] || 0 : had(id);
// the place the player is in right now, as the map knows it
export const hereNow = () => S.live.data ? Object.keys(S.G.areas).find(a => S.G.areas[a].mid === S.live.data.area) : null; // the area the player stands in
export const homeNow = () => { const L = S.live.data, a = L && Object.values(S.G.areas).find(e => e.mid === L.area); return a?.home ?? null; };
export const isDone = c => S.P.checks.includes(c.id);
export const visited = a => S.P.areas.includes(a);
// rooms with two versions
export const drawnAs = a => S.G.areas[a]?.as || a; // the area whose drawing stands for it
export const versions = a => S.G.versions[drawnAs(a)] || [a];
export const been = a => versions(a).some(visited);
export const alike = a => versions(a).filter(x => S.G.areas[x].name === S.G.areas[a].name); // those that are one and the same place to the player
export function standsFor(a) { // the version that matters now: where the player is, or the one that can be reached without the story, or the last one visited
  const l = S.G.versions[drawnAs(a)]; if (!l) return a;
  const here = hereNow(), later = S.G.travel.same[drawnAs(a)];
  return l.includes(here) ? here : openWorld() && l.includes(later) ? later : S.P.areas.findLast(x => l.includes(x)) || drawnAs(a);
}
export function oneEach(a) { // one version for every name, for lists
  const now = standsFor(a), name = x => S.G.areas[x].name, l = versions(a);
  return [now, ...l.filter((x, i) => name(x) !== name(now) && l.findIndex(y => name(y) === name(x)) === i)];
}
export const met = i => S.P.met.includes(String(i)) || S.live.data?.shop === +i && !looking(); // whoever is being talked to counts at once
export const beaten = b => S.P.beaten.includes(b.id) || !!b.check && S.P.checks.includes(b.check); // nobody pays for a fight that was not won
export const isRevealed = k => S.P.revealed.includes(k);

// the events that open a way, and the byte of the boss behind each
export const FIGHTS = { 'Defeat Ghis': 'A28', 'Defeat Vossler': 'A3B', 'Defeat Bergan': 'A3C', 'Defeat Earth Tyrant': 'A03', 'Defeat Cid': 'A29' };
export const happened = id => !(id in FIGHTS) ? !id.endsWith('Chocobo') : S.P.beaten.includes(FIGHTS[id]);
let shortest = null;
// some rewards only exist in the Randomizer: the stages of the Trials, and one of the moogles'
let playing = null;
function forThisMode() {
  if (playing === S.P.mode) return;
  playing = S.P.mode;
  const all = Object.values(S.G.checkById);
  for (const c of all) c.absent = !openWorld() && (c.id === '90CA' || c.traits.some(t => /^Trial\d/.test(t)));
  S.G.checks = all.filter(c => !c.absent);
  for (const r of S.G.regions) r.checks = S.G.checks.filter(c => c.place === r.id);
}
// with a shuffled party a place no longer gives the character of the original game. Who joins where is a secret, so only those who are in the party count
export const shuffled = () => openWorld() && !!S.seed.order?.some((c, n) => c !== n);
const owned = id => shuffled() && PEOPLE.includes(id) ? +party().some(p => PEOPLE[p.c] === id) : had(id);
const rules = () => shuffled() ? S.G.logic.map(r => r.gives.some(g => PEOPLE.includes(g)) ? { ...r, gives: r.gives.filter(g => !PEOPLE.includes(g)) } : r) : S.G.logic;
function derive() { forThisMode(); S.w = solve(owned, rules()); shortest = null; }
// the easiest ways to meet a requirement: what is missing for it, what has to be done first, and where it leads through
export const waysTo = text => (shortest ??= waysFrom(owned, rules(), isPlace, happened))(req(text));

// 'done' | 'open' | 'locked'; outside Open World the story decides, so nothing is ever called locked
export const status = c => isDone(c) ? 'done' : !openWorld() || check(req(c.req), S.w) ? 'open' : 'locked';
export const regionOpen = r => !openWorld() || r.req === null || check(req(r.req), S.w);
export const wayTo = id => S.G.areas[id].req ?? S.G.regions[S.G.areas[id].home]?.req ?? ''; // what it takes to get to an area
export const areaOpen = id => !openWorld() || check(req(wayTo(id)), S.w);
export const placeOpen = n => !openWorld() || !!S.G.places[n].free || S.w.got.has(n);
export const chestNeed = (a, c) => !openWorld() || check(req(S.G.areas[a].chestReq?.[c.off] ?? wayTo(a)), S.w); // can this treasure be reached?
export const shopOpen = (s, a) => !openWorld() || check(req(s.req ?? wayTo(a)), S.w); // each flight has its own shop
// the Clan Primer (8071) is only asked for when Montblanc pays for the fight
const noPrimer = t => t.replace(/I\((8071|Clan Hall)\)\|?/g, '').replace('|)', ')').replace('AND()', '');
const byEvent = b => { const e = Object.keys(FIGHTS).find(k => FIGHTS[k] === b.id); return e && S.G.logic.find(r => r.gives.includes(e)).req; };
const needOf = b => b.check ? b.kind === 'hunt' ? S.G.checkById[b.check].req : noPrimer(S.G.checkById[b.check].req) : byEvent(b) ?? wayTo(b.area);
export const fight = b => ({ boss: b, req: needOf(b), status: beaten(b) ? 'done' : !openWorld() || check(req(needOf(b)), S.w) ? 'open' : 'locked' });
export const bosses = (...kinds) => S.G.bosses.filter(b => (!kinds.length || kinds.includes(b.kind)) && !(openWorld() && b.area === 'naf_a02')); // Open World starts after the attack on Nalbina
export const why = text => explain(req(text), S.w);
// what is still missing for something, in a few words and by the easiest way: "Broken Key and Clan Primer". Never where to find it
const PROOF = { Hunt: n => `${n} Hunts Done`, Esper: n => n > 1 ? `${n} Espers` : 'an Esper', Trophy: n => n > 1 ? `${n} Trophies` : 'a Trophy', HuntClubStart: () => 'the Hunt Club', HuntClubKill: n => `${n} Kinds of Rare Game Hunted`, Jovy: n => `${n} Hunts with Jovy`, Guest: () => 'a Guest' };
const say = ([id, n]) => S.G.items[id] ? S.G.items[id].name + (n > 1 ? ` \u00d7${n}` : '') : PROOF[id]?.(n) || label(id);
const listed = l => l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '';
export function missing(text) {
  const [way, ...more] = waysTo(text).filter(w => w.need.size);
  if (!way) return '';
  const l = [...way.need].map(say);
  return (l.length > 4 ? listed([...l.slice(0, 3), `${l.length - 3} more`]) : listed(l)) + (more.length ? ', or another way' : '');
}
// what has to be done on the way to something that is within reach already: "Defeat Vossler"
export function before(text) {
  const way = waysTo(text)[0];
  return way && !way.need.size ? listed(way.acts.map(a => label(a))) : '';
}
export function firsts(text) { // the same as a list: [words, the boss it is about]
  const way = openWorld() && waysTo(text)[0];
  return way && !way.need.size ? way.acts.map(a => [label(a), FIGHTS[a]]) : [];
}

export const itemStats = i => S.seed.equipment?.[i.id] || i.stats;
export const price = i => itemStats(i)?.price || i.price || 0;
// stats of gear nobody has found yet are a spoiler in a randomizer; they can be shown for one item, or for all in the Items list
export const statsKnown = id => seen(id) || !randomized() || isRevealed('stats') || isRevealed('stats:' + id) || shownInside(id);
// May the contents of a treasure be shown? The player asked to see all of them, or those of places they have been to, or this one; or it is open already
export const hoardShown = a => chestsKnown() && (isRevealed('hoards') || isRevealed('been') && visited(a));
export const insideShown = (a, c) => hoardShown(a) || !!chestOpened(a, c) || isRevealed('chest:' + chestKey(a, c));
let inside = new Set(), insideAt = '';
export function shownInside(id) { // what can be seen in a treasure is known like the goods of a shop
  const now = `${S.rev} ${S.liveRev} ${S.seedInfo.rev}`;
  if (now !== insideAt) { insideAt = now; inside = new Set(!chestsKnown() ? [] : Object.keys(S.G.areas).flatMap(a => chestsOf(a).filter(c => c.gilChance < 100 && insideShown(a, c)).flatMap(c => [...c.items, ...c.rare]))); }
  return inside.has(id);
}
export const statsAreReal = () => !randomized() || !!(S.seed.sure || S.seed.equipment); // sure: read from the running game, where a missing part means nothing was changed
// every licence that lets you use it; a randomizer may put the same magick on several
export function licenses(i) {
  const magick = i.act != null, n = magick ? i.act : parseInt(i.id, 16);
  return !magick && i.id[0] !== '1' ? [] : (S.seed.licenses || S.G.licenses).filter(l => l.contents.includes(n) && (!magick || l.kind > 8 && l.kind < 15)).map(l => l.jobs ? l : { ...l, jobs: [] });
}
// The Randomizer made rewards of what some urns, rare game and two people hold in the original game: maps, candles, trophies and two key items
const olden = new WeakMap();
function asBefore(p) {
  if (!olden.has(p)) olden.set(p, { ...p, ...Object.fromEntries(Object.entries(S.G.was).map(([c, i]) => [c, { gil: 0, items: [[i, 1]] }])) });
  return olden.get(p);
}
export const prizes = () => { const p = S.seed.prizes || (randomized() && !S.seed.sure ? null : S.G.prizes); return p && !openWorld() ? asBefore(p) : p; };
const goods = () => S.seed.shops || (randomized() && !S.seed.sure ? null : S.G.shops.map(s => s.stages));
export const chestsOf = a => S.seed.chests?.[a] || S.G.areas[a].chests;
export const chestsKnown = () => !randomized() || !!S.seed.chests;
export const chestKey = (a, c) => `${a}:${c.off}`;
export const chestOpened = (a, c) => S.P.chests[chestKey(a, c)] || (c.flag !== 255 && chestsKnown() && !S.seed.chestsByArea && S.live.data?.chests.includes(c.flag));

export function stock(i) {
  const stages = goods()?.[i];
  const manual = S.P.shopSeen[i] || [];
  if (!stages) return { known: false, now: manual, later: [] };
  const L = S.live.data || S.P.last, now = [], later = []; // the game is closed: as it was last
  for (const [kind, v, ids] of stages) (!kind || L && (kind === 'story' ? L.scenario >= v : L.rank >= v) ? now : later).push(...ids);
  return { known: true, now: [...new Set([...now, ...manual])], later: [...new Set(later)].filter(x => !now.includes(x)) };
}
export const BARE = '1000'; // no weapon at all: always there, and the game shows its stats like those of a weapon
// has the player laid eyes on this item?
export function seen(id) {
  return id === BARE || had(id) > 0 || !!S.P.known?.includes(id) || !!S.P.tags[id]?.length || S.P.met.some(i => stock(+i).now.includes(id)) || Object.values(S.P.shopSeen).some(l => l.includes(id));
}

// ---------------------------------------------------------------- enemies and what they carry
export const foeAt = (a, u) => (S.seed.foes?.[a.slice(0, 5)] || S.G.foes[a.slice(0, 5)])[u.u];
// what it carries: [how, item, key item needed, chance]; files read by an older version of the app lack the chance, there the original one counts
export const waysOf = (a, u) => foeAt(a, u).ways.map(w => w[2] && !w[3] ? [...w.slice(0, 3), S.G.foes[a.slice(0, 5)][u.u]?.ways.find(x => x[0] === w[0])?.[3]] : w);
const FOE_STATS = ['cp', 'hp', 'mp', 'str', 'mag', 'vit', 'spd', 'eva', 'def', 'mres', 'atk', 'lp', 'gil', 'exp'];
// { hp: [lowest, highest], ... } of one group; an enemy's level is between the one in the script and that plus its range
export function foeStats(a, u) {
  const { at, per } = foeAt(a, u);
  return at ? Object.fromEntries(FOE_STATS.map((k, i) => [k, [at[i], at[i] + per[i] * u.r]])) : null;
}
export const span = l => [Math.min(...l.map(x => x[0])), Math.max(...l.map(x => x[1]))];
export const levels = units => span(units.map(u => [u.lv, u.lv + u.r]));
const KIND = { story: 'boss', esper: 'boss', optional: 'boss', hunt: 'hunt', rare: 'rare' };
let carriers = null; // name -> { ways: Map(way -> Set of items), areas, groups: every place and level it appears at }
export function foeBook() {
  if (carriers) return carriers;
  carriers = new Map();
  const fights = new Map(S.G.bosses.flatMap(b => (b.units || []).map(u => [b.area + u.first, KIND[b.kind]]))), usual = new Set();
  for (const e of Object.values(S.G.areas)) for (const f of e.foes) if (!f.special) for (const u of f.units) usual.add(u.first);
  for (const [a, e] of Object.entries(S.G.areas)) if (e.home != null) for (const f of e.foes) for (const u of f.units) {
    let b = carriers.get(u.name);
    if (!b) carriers.set(u.name, b = { name: u.name, areas: new Set(), ways: new Map(), odds: new Map(), groups: [] });
    b.areas.add(a);
    if (!b.groups.some(g => g.a === a && g.u.u === u.u && g.u.lv === u.lv && g.u.r === u.r)) b.groups.push({ a, u, kind: f.special && fights.get(a + u.first) || (f.special && !usual.has(u.first) ? 'rare' : 'usual') });
    for (const [how, id, key, odds] of waysOf(a, u)) { const k = how + (key ? ':' + key : ''); if (odds) { const o = k + id; b.odds.set(o, (b.odds.get(o) || new Set()).add(odds)); } if (!b.ways.has(k)) b.ways.set(k, new Map()); const m = b.ways.get(k); if (!m.has(id)) m.set(id, new Set()); m.get(id).add(a); }
  }
  return carriers;
}
export const foesKnown = () => !randomized() || !!S.seedInfo.root; // without the files nobody can say what a seed's enemies carry
export function carriedBy(id) { // -> [{ name, hows, areas }]
  const out = [];
  for (const b of foeBook().values()) {
    const hows = [], areas = new Set();
    for (const [k, m] of b.ways) if (m.has(id)) { hows.push(k); m.get(id).forEach(a => areas.add(a)); }
    if (hows.length) out.push({ name: b.name, hows, odds: Object.fromEntries(hows.filter(k => b.odds.has(k + id)).map(k => [k, [...b.odds.get(k + id)]])), areas: [...areas] });
  }
  return out;
}
export const recipes = () => (S.seed.bazaar || S.G.bazaar).map((r, i) => ({ ...r, name: S.G.bazaar[i]?.name || 'Bazaar Goods' }));

// Places an item can be got from, in this playthrough's data (null = the randomizer files are not loaded): quests, treasures, merchants, what scripts
// hand out besides, what the party brings along, treasures that only have it for wearers of the Diamond Armlet (rare), and the Trials
export function sources(id, original = false) {
  const pz = original ? asBefore(S.G.prizes) : prizes(), out = [], armlet = [];
  if (!pz) return null;
  const holds = c => c.gilChance < 100 && (c.items.includes(id) ? out : c.rare.includes(id) && armlet), put = (place, list) => list.push({ ...place, rare: list === armlet });
  for (const c of S.G.checks) if (pz[c.id]?.items.some(x => x[0] === id)) out.push({ check: c });
  if (original || chestsKnown()) for (const [a, e] of Object.entries(S.G.areas)) (original ? e.chests : chestsOf(a)).forEach((c, i) => { if (holds(c)) put({ area: a, i }, holds(c)); }); // i: which one of the area it is
  const shops = original ? S.G.shops.map(s => s.stages) : goods() || [];
  shops.forEach((st, i) => { if (S.G.shops[i].at.length && st.some(x => x[2].includes(id))) out.push({ shop: i }); });
  for (const g of S.G.gifts) {
    const at = !original && openWorld() && g.now || g.at;
    if (at.length && (g.item ? g.item === id : pz[g.reward]?.items.some(x => x[0] === id)) && !out.some(s => s.gift?.how === g.how && s.at[0] === at[0])) out.push({ gift: g, at });
  }
  const start = original || !randomized() ? S.G.start : S.seed.start || {};
  for (const [who, l] of Object.entries(start)) if (l.includes(id)) out.push({ who });
  if (original || !randomized() || S.seed.trials) S.G.trials.forEach((t, n) => { const l = (original || !S.seed.trials ? t.chests : S.seed.trials[n]).map(holds).filter(Boolean); if (l.length) put({ stage: n + 1 }, l.includes(out) ? out : armlet); });
  return [...out, ...armlet];
}
// Is everything known that can hold an item? Then one without a source does not exist in this playthrough. 'goods': all but what the merchants sell
export const known = () => !prizes() || randomized() && !(S.seed.chests && S.seed.trials && S.seed.start && foesKnown()) ? '' : goods() ? 'all' : 'goods';

const EVENTS = {
  'Defeat Ghis': 'Defeat Judge Ghis', 'Defeat Vossler': 'Defeat Vossler', 'Defeat Bergan': 'Defeat Judge Bergan', 'Defeat Cid': 'Defeat Cid in Draklor', 'Defeat Earth Tyrant': 'Defeat the Earth Tyrant',
  HenneChocobo: 'Ride a Chocobo Through the Ozmone Plain', MosphoranChocobo: 'Ride a Chocobo Through the Mosphoran Highwaste',
  HuntClubStart: 'Start the Hunt Club', HuntClubKill: 'Hunt Rare Game', Hunt: 'Complete Hunts', Esper: 'Win Espers', Trophy: 'Collect Hunt Club Trophies', Guest: 'Have a Guest with You', Jovy: 'Meet Jovy During Hunts', Victory: 'Win the Final Battle',
};
export const isPlace = id => id in S.G.places;
export const label = id => S.G.items[id]?.name || EVENTS[id] || (isPlace(id) ? 'Reach ' + S.G.places[id].label : /^[A-Z][a-z]+$/.test(id) ? `${id} in the Party` : id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
