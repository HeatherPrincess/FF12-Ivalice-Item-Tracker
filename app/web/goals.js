// What a run is after, what is still missing for it, and which key items still help with it.
import { S, had, isDone, beaten, bosses, fight, prizes, openWorld, randomized, chestsOf, chestOpened, setting, label, isPlace } from './store.js';
import { req, mentions, check, solve } from './logic.js';
import { bossKnown } from './words.js';

const WRIT = '8070', ACCESS = '2118', CID = '918F', CLIFF = 'Ridorana Cataract'; // CID: the reward for beating Cid in the Pharos, which is only reached by airship
const NAMES = { [WRIT]: ['Writ of Transit'], [ACCESS]: ['Access Key', 'Access Keys'], 2116: ['Black Orb', 'Black Orbs'], '808B': ['Sword', 'Swords'], 8078: ['Magick Stone', 'Magick Stones'] };
const esperNames = () => Object.values(S.G.items).filter(i => i.cat === 'Esper').map(i => 'Defeat ' + i.name);
const SETS = { // goals that are simply a number of rewards or fights
  espers: () => { const n = esperNames(); return S.G.checks.filter(c => n.some(x => c.name.startsWith(x))); },
  hunts: () => S.G.checks.filter(c => c.hunt),
  clan: () => S.G.checks.filter(c => c.traits.includes('ClanBoss')),
  rewards: () => S.G.checks,
  bosses: () => bosses('story', 'esper', 'optional').map(fight),
};
const over = c => c.boss ? beaten(c.boss) : isDone(c);
export const GOALS = [['finish', 'Finish the Game', ''], ['bosses', 'Defeat All Bosses', 'Bosses'], ['espers', 'Defeat All Espers', 'Espers'], ['hunts', 'Complete All Hunts', 'Hunts'], ['clan', 'Clan Bosses', 'Clan Bosses'], ['rewards', 'Collect Every Reward', 'Rewards']];
const USUAL = ['finish']; // what nearly everyone is after
export const goals = () => { const own = setting('goals', USUAL); return own.length ? own : USUAL; };

let sets = {}, playing; // which fights exist depends on the way of playing
export const tally = g => { if (playing !== S.P.mode) { playing = S.P.mode; sets = {}; } const l = sets[g] ??= SETS[g](); return { name: GOALS.find(x => x[0] === g)[2], n: l.filter(over).length, of: l.length }; };

// Beating Cid gives the Writ unless the seed was made without that option
export const cidHasWrit = () => !prizes() || !!prizes()[CID]?.items.some(x => x[0] === WRIT);
export const cidNeeds = () => S.G.checkById[CID].req;

function step(node) {
  while (node.of?.length === 1) node = node.of[0];
  const ids = node.of ? node.of.map(x => x.id) : [node.id], need = node.n || 1, name = NAMES[ids[0]] || [label(ids[0])];
  return { ids, need, have: Math.min(need, node.of ? ids.filter(i => had(i)).length : had(ids[0])), name: name[need > 1 ? 1 : 0] || name[0] };
}
// -> { over, ready, steps }: the short list of what beating the game takes. Outside Open World the story leads there, boss by boss
export function finish() {
  if ((S.live.data || S.P.last)?.victory) return { over: true, ready: 'The Game Is Beaten', steps: [] };
  if (!openWorld()) { const story = bosses('story'), n = story.filter(beaten).length; return { ready: '', story: true, steps: [{ ids: [], need: story.length, have: n, name: 'Story Bosses' }] }; }
  const writ = had(WRIT) > 0, last = [step({ id: WRIT, n: 1 }), step({ id: ACCESS, n: 1 })];
  if (writ || !cidHasWrit()) return { ready: last.every(s => s.have >= s.need) ? 'Bahamut Is Open' : '', steps: last };
  const flight = Math.max(...S.G.logic.filter(r => r.gives.includes(CLIFF)).map(r => +(r.req.match(/2118\|(\d)/)?.[1] || 1)));
  const way = [step({ id: ACCESS, n: flight }), ...req(cidNeeds()).of.filter(x => !isPlace(x.id)).map(step)];
  return { ready: way.every(s => s.have >= s.need) ? 'Cid Can Be Fought in the Pharos' : '', steps: [last[0], ...way] };
}

// How far the run is, in percent: the average of its goals. On the way to the end of a seed the key items for the fight against Cid are worth
// 80 of the 100 (or, if the Writ is hidden somewhere, everything that was looked into), the Writ makes it 90 and the Access Key 95.
export function percent() {
  const share = l => { const need = l.reduce((n, s) => n + s.need, 0); return need ? l.reduce((n, s) => n + s.have, 0) / need : 1; };
  const looked = () => { let n = 0, of = 0; for (const c of S.G.checks) { of++; n += isDone(c) ? 1 : 0; } for (const a of Object.keys(S.G.areas)) for (const c of chestsOf(a)) { of++; n += chestOpened(a, c) ? 1 : 0; } return of ? n / of : 0; };
  const one = g => {
    if (g !== 'finish') { const t = tally(g); return t.of ? t.n / t.of : 1; }
    const end = finish(); if (end.over) return 1;
    if (end.story) return share(end.steps) * .99;
    const rest = share(end.steps.filter(s => !s.ids.includes(WRIT)));
    return had(WRIT) ? .9 + .05 * rest : .8 * (cidHasWrit() ? rest : looked());
  };
  const l = goals().map(one);
  return Math.floor(l.reduce((s, x) => s + x, 0) / l.length * 100 + 1e-9);
}

export function percentText() { // what the number is made of
  const on = goals(), end = on.includes('finish') ? finish() : null;
  if (on.length > 1) return 'The average of what you are going for, which you choose in Options under Goals.';
  if (!end) return `${GOALS.find(x => x[0] === on[0])[1]}: ${tally(on[0]).n} of ${tally(on[0]).of}.`;
  if (end.over) return 'Nothing is left to do.';
  if (end.story) return 'It counts the story bosses.';
  if (had(WRIT)) return 'The Writ of Transit brings you to 90%, a Systems Access Key to 95%. The last fight is the rest.';
  return cidHasWrit() ? 'The Key Items you need to reach and fight Doctor Cid count for 80%. With the Writ of Transit it is 90%, the last fight makes it 100%.' : 'The Writ of Transit can be anywhere, so every reward and treasure you look into counts, up to 80%. Finding it makes it 90%, the last fight 100%.';
}

// The next step in a few words. Never says where something hidden is, or the name of a boss nobody has met
export const ownObjective = () => (S.P.notes.objective || '').trim(); // what the player wrote instead
export function objective(end = finish()) {
  if (end.over) return 'The Game Is Beaten';
  const last = 'Take the Strahl to Bahamut';
  if (end.story) {
    const next = bosses('story').find(b => !beaten(b));
    return !next || next.area.startsWith('bhm') ? last : bossKnown(next) ? 'Defeat ' + next.name.replace(/ \(.*/, '') : 'Follow the Story';
  }
  if (had(WRIT)) return had(ACCESS) ? last : 'Find a ' + S.G.items[ACCESS].name;
  return end.ready ? 'Defeat Doctor Cid in the Pharos' : 'Find the ' + S.G.items[WRIT].name;
}

// Does something in this list of requirements depend on the key? Either it is named there, or a way that is open now would be shut
// without it, or no other set of items gets there at all.
const always = new Map(); // key -> what everything else together opens
let now = null, without = new Map();
const but = (cache, have, key) => { if (!cache.has(key)) cache.set(key, solve(i => i === key ? 0 : have(i), S.G.logic)); return cache.get(key); };
const lacking = key => { if (now !== S.w) { now = S.w; without = new Map(); } return but(without, had, key); }; // everything the player can do, but without this key
export const thanksTo = (key, text) => !!text && check(req(text), S.w) && !check(req(text), lacking(key));
function depends(key, texts) {
  const held = lacking(key), rest = but(always, i => S.G.items[i] ? 99 : 0, key);
  return texts.some(t => { const n = req(t); return mentions(n).has(key) || check(n, S.w) && !check(n, held) || !check(n, rest); });
}
// Key items the player holds that still open something the goals need, oldest first
export function helpfulKeys() {
  const on = goals(), end = on.includes('finish') ? finish() : null, looking = end && !end.over && !end.story && !end.steps.every(s => s.have >= s.need) && !end.ready;
  const texts = new Set(), listed = new Set(looking ? end.steps.flatMap(s => s.ids) : []);
  // while something is missing it can be anywhere, so every place that is not done yet counts
  const todo = looking ? S.G.checks : on.filter(g => g !== 'finish').flatMap(g => { tally(g); return sets[g]; });
  for (const c of new Set(todo)) if (!over(c)) texts.add(c.req);
  if (looking && randomized()) for (const [a, e] of Object.entries(S.G.areas)) for (const c of e.chests) if (e.req && !chestOpened(a, c)) texts.add(e.chestReq?.[c.off] ?? e.req);
  const list = [...texts], when = i => S.P.finds.map(r => r[0]).lastIndexOf(i);
  return Object.keys(S.P.most).filter(i => S.G.items[i]?.cat === 'Key' && !listed.has(i) && had(i) && depends(i, list)).sort((a, b) => when(a) - when(b));
}
