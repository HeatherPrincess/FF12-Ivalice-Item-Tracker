// The Progress view: what can be done next and where to go for it, quests, hunts and everything else there is to do.
// It never says where something is hidden: only what the player can do with what they have, and what is still needed for the rest.
import { randomized, S, status, isDone, fight, had, been as wasIn, regionOpen, homeNow, openWorld, missing, before, esc } from './store.js';
import { tick } from './switches.js';
import { mentions, req, uses } from './logic.js';
import { finish, thanksTo, objective as nextStep, ownObjective, percent, percentText } from './goals.js';
import { showing } from './panel.js';
import { cap } from './caps.js';
import { icon } from './icons.js';
import { MAIN, QUESTS, WITH_HUNT } from './quests.js';
import { memberRows, memberCard } from './members.js';
import { justFace } from './party.js';
import { areaName, bossName, checkTitle } from './words.js';
import { wareZones, wareCount, wareLine, readyWares, hunting } from './bazaar.js';
import { treasureZones, treasureCount, treasureLine, nextTreasures } from './treasures.js';

const STATES = [['', 'All'], ['open', 'Can Be Done Now'], ['locked', 'Not Possible Yet'], ['done', 'Done']];
const root = document.getElementById('progress-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), ul = root.querySelector('.list');
let group = 'next', only = '', words = '';

head.innerHTML = `<input class="narrow" type="search" placeholder="Filter by Quest, Place or Item" aria-label="Filter This List" autocomplete="off"><div class="types states" role="group" aria-label="Show">${STATES.map(([k, n]) => `<button data-only="${k}">${n}</button>`).join('')}</div><p></p><div class="checks" hidden></div>`;
const again = () => { renderProgress(); ul.scrollTop = 0; };
export const shownGroup = () => group;
export const showGroup = k => { group = k; only = words = ''; head.querySelector('.narrow').value = ''; again(); };
export const findCurrent = () => { const e = ul.querySelector('[aria-current]'); if (e) e.scrollIntoView({ block: 'center' }); }; // the line of the page that is open
nav.onclick = e => { const b = e.target.closest('button'); if (b) showGroup(b.dataset.group); };
head.addEventListener('input', e => { if (e.target.matches('.narrow')) { words = e.target.value; again(); } });
head.addEventListener('click', e => { const b = e.target.closest('[data-only]'); if (b) { only = b.dataset.only; again(); } });

// ---------------------------------------------------------------- everything as rows: { key, status, text, place, need, go, tick }
const G = () => S.G, check = id => G().checkById[id], there = l => l.filter(c => c && !c.absent);
const state = l => l.every(x => x === 'done') ? 'done' : l.includes('open') ? 'open' : 'locked';
const placeOf = c => c.spot ? areaName(c.spot.area) : c.place != null ? G().regions[c.place].name : c.area;
function checkRow(c, text, at) {
  return { key: c.id, status: status(c), text: text || checkTitle(c), place: at ? areaName(at) : placeOf(c), region: at ? G().areas[at].home : c.place, req: c.req, go: 'check:' + c.id, tick: 'done:' + c.id };
}
function bossRow(b, text) {
  const f = fight(b);
  return { key: b.id, status: f.status, text: text || bossName(b), place: areaName(b.area), region: G().areas[b.area].home, req: f.req, go: 'boss:' + b.id, tick: b.check && isDone({ id: b.check }) ? '' : 'beat:' + b.id };
}
function step([ids, text, at]) { // a step can bring several rewards, or be a fight
  if (ids.startsWith('b:')) return bossRow(G().bosses.find(b => b.id === ids.slice(2)), text);
  const l = there(ids.split(' ').map(check)), rows = l.map(c => checkRow(c, text, at)), next = rows.find(r => r.status === 'open') || rows.find(r => r.status !== 'done') || rows[0];
  return next && { ...next, ids: l.map(c => 'check:' + c.id), status: state(rows.map(r => r.status)), left: rows.filter(r => r.status !== 'done').length, of: rows.length };
}
const chain = l => l.map(([name, steps]) => ({ name, rows: steps.map(step).filter(Boolean) })).filter(q => q.rows.length);
const having = t => c => c.traits.includes(t), named = r => c => r.test(c.name);
const plain = (name, l, text, at) => ({ name, rows: l.map(c => checkRow(c, text && text(c), at)) }), clan = (name, l, text) => plain(name, l, text, 'rbn_a14');
const first = c => +(c.name.match(/\d+/)?.[0] ?? 999), byNumber = (a, b) => first(a) - first(b);
function hunts() {
  const rows = G().checks.filter(c => c.hunt).sort((a, b) => first(a) - first(b)).flatMap(c => {
    const more = WITH_HUNT[first(c)], extra = more && check(more[0]), lair = c.lair.areas[0] ? areaName(c.lair.areas[0]) : c.lair.regions[0] != null ? G().regions[c.lair.regions[0]].name : placeOf(c);
    return [{ ...checkRow(c, c.hunt), place: lair, words: placeOf(c) }, ...(extra ? [{ ...checkRow(extra, more[1]), sub: true, words: c.hunt }] : [])];
  });
  const his = r => r.req && mentions(req(r.req)).has('8071');
  return openWorld() ? [{ name: 'Hunts from the Notice Boards', rows: rows.filter((r, i) => !his(r.sub ? rows[i - 1] : r)) }, { name: 'Hunts from Montblanc', rows: rows.filter((r, i) => his(r.sub ? rows[i - 1] : r)) }] : [{ name: 'Hunts', rows }];
}
const esperFight = c => { const b = G().bosses.find(b => b.kind === 'esper' && b.check === c.id); return b ? bossRow(b) : checkRow(c); };
const club = c => /^Hunt Club Owner|^All Trophies/.test(c.name) || / Trophy$/.test(c.name);
const GROUPS = {
  main: ['Main Path', () => openWorld() ? chain(MAIN) : []],
  party: ['Party Members', () => [{ name: 'Party Members', rows: memberRows() }]],
  quests: ['Quests', () => chain(QUESTS)],
  hunts: ['Hunts', hunts],
  clan: ['Clan', () => [clan('Rewards for Your Rank', G().checks.filter(having('ClanRank')).sort((a, b) => b.name.includes('Moppet') - a.name.includes('Moppet')), c => c.name.replace('Clan Rank: ', '')), clan('Rewards for Bosses', G().checks.filter(having('ClanBoss')), c => openWorld() || isDone(c) ? c.name.replace('Clan Boss: ', '') : 'Unknown Boss'), clan('Rewards for Espers', G().checks.filter(having('ClanEsper')).sort(byNumber), c => { const n = +c.name.match(/\d+/)[0]; return n > 1 ? `${n} Espers Won` : 'First Esper Defeated'; })]],
  espers: ['Espers', () => [{ name: 'Espers', rows: G().checks.filter(c => /^Defeat /.test(c.name) && G().bosses.some(b => b.kind === 'esper' && b.check === c.id)).map(esperFight) }]],
  club: ['Hunt Club', () => [plain('Rare Game', G().checks.filter(named(/ Trophy$/)), c => openWorld() || isDone(c) ? c.name.replace(/ - .*/, '') : 'Unknown Rare Enemy'), plain('Rewards from the Club', G().checks.filter(c => club(c) && !/ Trophy$/.test(c.name)), c => c.name.replace(/^Hunt Club Owner (\d+) Trophy Rares Defeated/, 'The owner of the club: $1 kinds of rare game').replace(/^All Trophies Turn In (\d)/, 'All 30 Trophies Handed Over, Reward $1')),
    plain('Shop of the Shifty-eyed Man', G().checks.filter(having('Outfitters')), c => { const n = c.name.match(/\d+/g).map(Number); return ['Atak', 'Blok', 'Stok'].map((w, i) => n[i] ? `${w} ${n[i]}` : '').filter(Boolean).join(', '); })]],
  collect: ['Collections', () => [plain('Pinewood Chops', G().checks.filter(c => /wood Chop/.test(c.name)).sort(byNumber)), plain('Black Orbs', G().checks.filter(named(/^Black Orb/)).sort(byNumber)), plain('Maps and Candles', G().checks.filter(named(/^(Map|Candle) of /)), c => c.name.replace(/ Urn$/, ''))]],
  trials: ['Trials', () => [plain('Trials', G().checks.filter(c => c.traits.some(t => /^Trial\d/.test(t))))]],
};
let made = null, all = {};
function groups() { // what is not named anywhere is listed as well
  if (made === S.w) return all;
  made = S.w; all = {};
  for (const [k, [, f]] of Object.entries(GROUPS)) all[k] = f().filter(z => z.rows.length);
  const listed = new Set([...MAIN, ...QUESTS].flatMap(q => q[1]).flatMap(s => s[0].split(' ')).concat(Object.values(all).flat().flatMap(z => z.rows.filter(r => !r.m).map(r => r.go.startsWith('check:') ? r.key : G().bosses.find(b => b.id === r.key).check))));
  const rest = openWorld() ? G().checks.filter(c => !listed.has(c.id)) : [];
  if (rest.length) all.quests.push(plain('Other Rewards', rest));
  return all;
}

// ---------------------------------------------------------------- key items, places, and what to do next
// what opens half the world: with these, nearly everything would count as thanks to a key item
const WIDE = i => ['2118', '8071', '80E0', '80E1', '80E2', '80E3', '80E4', '80E5'].includes(i) || / Greens$/.test(G().items[i].name);
const held = () => Object.values(G().items).filter(i => i.cat === 'Key' && had(i.id));
function keyRows() {
  return held().map(i => {
    const u = uses(i.id, G().logic, G().checks), left = u.direct.filter(c => !isDone(c)), open = left.filter(c => status(c) === 'open'), ways = u.opens.some(r => r.gives.some(g => g in G().places));
    return { key: i.id, icon: i, status: open.length ? 'open' : left.length || ways ? 'locked' : 'done', text: i.name, about: (openWorld() && i.hint) || i.help || '', state: !openWorld() ? '' : open.length ? `${open.length} Thing${open.length > 1 ? 's' : ''} to Do Now` : left.length ? 'Still Needed' : ways ? 'Opens Ways' : u.direct.length ? 'Used Up' : '', go: 'item:' + i.id };
  }).sort((a, b) => (a.status === 'done') - (b.status === 'done') || (b.status === 'open') - (a.status === 'open'));
}
function placeRows() {
  return G().regions.filter(r => r.req !== null).map(r => {
    const left = r.checks.filter(c => !isDone(c)).length, been = r.rooms.some(wasIn), open = regionOpen(r);
    return { key: 'r' + r.id, status: open ? been ? 'done' : 'open' : 'locked', text: r.name, place: left ? `${left} Thing${left > 1 ? 's' : ''} to Get` : 'Nothing Left to Get', region: r.id, req: r.req, state: been ? 'Been There' : open ? 'You Can Go There' : '', go: 'region:' + r.id, left };
  }).sort((a, b) => a.text.localeCompare(b.text));
}
function next() {
  const all = groups(), home = homeNow(), near = l => [...l].sort((a, b) => (b.region === home) - (a.region === home)), out = [];
  const lines = [...all.main.map(q => [q, 1]), ...all.quests.map(q => [q, 0])], keys = new Set(held().map(i => i.id).filter(i => !WIDE(i)));
  const using = r => [...keys].filter(k => thanksTo(k, r.req)), open = r => r.status === 'open';
  const withKey = [], go = [], begin = [];
  for (const [q] of lines) {
    let first = true; // of a quest only the next step, unless a key item asks for another one
    for (const r of q.rows.filter(open)) {
      const k = using(r), row = { ...r, name: q.name, icon: k.length ? G().items[k[0]] : null };
      if (k.length) withKey.push(row); else if (first) (q.rows.some(x => x.status === 'done') ? go : begin).push(row);
      first = false;
    }
  }
  const marks = all.hunts.flatMap(z => z.rows).filter(r => open(r) && !r.sub);
  for (const r of marks) { const k = using(r); if (k.length) withKey.push({ ...r, name: 'Hunt', icon: G().items[k[0]] }); }
  const zone = (name, rows, more, n = 8) => { if (rows.length) out.push({ name, rows: near(rows).slice(0, n), of: rows.length, more }); };
  zone('You Have the Key Items for These', withKey, '', 12);
  zone('Continue These', go, 'quests', 12);
  zone('Party Members Who Can Join You', all.party.flatMap(z => z.rows).filter(open), 'party', 6);
  const chests = nextTreasures(); // already in order
  if (chests.length) out.push({ name: 'Treasures You Can Open', rows: chests.slice(0, 5), of: chests.length, more: 'treasures' });
  const goods = readyWares(), prey = hunting();
  if (goods.length) out.push({ name: 'Goods the Bazaar Has for You', rows: goods.slice(0, 5), of: goods.length, more: 'bazaar' });
  if (prey.length) out.push({ name: 'Loot for the Bazaar Near You', rows: prey.slice(0, 5), of: prey.length, more: 'bazaar' });
  zone('Hunts You Can Do', marks.filter(r => !using(r).length), 'hunts', 6);
  zone('Places You Can Go, but Have Not Been To', placeRows().filter(r => r.status === 'open' && r.left), 'places', 6);
  zone('Quests You Can Begin', begin, 'quests');
  zone('Espers You Can Fight', all.espers.flatMap(z => z.rows).filter(open), 'espers', 4);
  return out;
}

// ---------------------------------------------------------------- drawing
const line = (r, sel, pics, plan) => {
  if (r.key.startsWith('t:')) return treasureLine(r, sel, plan);
  if (r.key.startsWith('w:')) return wareLine(r, sel);
  const need = r.status === 'locked' && r.req ? missing(r.req) : '', first = r.status === 'open' && r.req && openWorld() && r.about == null ? before(r.req) : '', word = r.state ?? (r.status === 'done' ? 'Done' : r.status === 'open' ? openWorld() ? first ? 'Within Reach' : 'Can Be Done Now' : '' : '');
  const circle = r.go.startsWith('region:') || r.go.startsWith('item:') || r.go.startsWith('foe:') || r.m ? '' : r.tick ? `<button class="tick" data-act="${r.tick}" aria-pressed="${r.status === 'done'}" aria-label="${r.status === 'done' ? 'Done' : 'Tick Off'}: ${esc(r.text)}" title="${r.status === 'done' ? 'Click If It Is Not Done After All' : 'Things are ticked off by themselves. Click to do it by hand'}"></button>` : '<span class="tick" aria-hidden="true"></span>';
  return `<li class="clue ${r.status}${r.sub ? ' sub' : ''}${r.about != null ? ' about' : ''}${circle ? '' : ' whole'}${pics || !circle ? '' : ' bare'}">${circle}<button class="line step" data-go="${r.go}" ${r.go === sel || r.ids?.includes(sel) ? 'aria-current="true"' : ''}><span class="ic">${r.icon ? icon(r.icon, 26) : r.m ? justFace(r.m.slot, 26) : r.go.startsWith('region:') ? '<i class="pin"></i>' : ''}</span><span class="nm">${r.name ? `<b>${esc(r.name)}</b>` : ''}${esc(r.text)}${r.of > 1 && r.left && r.status !== 'done' ? ` <small>${r.left} Left</small>` : ''}</span><span class="ps">${esc(r.about ?? r.place)}</span><em>${need ? `<small>Needs</small> ${esc(need)}` : `${esc(word)}${first ? `<small>${esc(cap(first))}</small>` : ''}`}</em></button></li>`;
};
function objective() {
  const end = finish(), last = end.story ? [] : ['8070', '2118'].map(id => [G().items[id], had(id)]);
  const text = end.over ? 'You have beaten the game.' : end.story ? `${end.steps[0].have} of ${end.steps[0].need} story bosses defeated.` : last.every(x => x[1]) ? 'You have both. The Strahl leaves from any aerodrome.' : 'Find both of these, then take the Strahl to Bahamut.';
  const far = percent();
  return `<li class="goal"><h3>Current Objective</h3><b>${esc(ownObjective() || nextStep(end))}</b><p>${text}</p><p class="far" title="${esc(percentText())}"><strong>${far}%</strong><span class="track"><i style="width:${far}%"></i></span></p><p class="how">${esc(percentText())}</p>${last.length && !end.over ? `<div>${last.map(([i, n]) => `<button class="${n ? 'has' : ''}" data-go="item:${i.id}">${icon(i, 26)}<span>${esc(i.name)}</span><em>${n ? 'Found' : 'Not Found Yet'}</em></button>`).join('')}</div>` : ''}</li>`;
}
export function renderProgress() {
  if (!S.P) return;
  const all = groups(), count = l => { const r = l.flatMap(z => z.rows); return [r.filter(x => x.status === 'done').length, r.length]; };
  if ((group === 'main' || group === 'party') && !openWorld() || group === 'trials' && !all.trials.length) group = 'next';
  const link = (k, n, c, full) => `<button data-group="${k}" ${k === group ? 'aria-current="true"' : ''}><span>${n}</span><b ${full ? 'class="full"' : ''}>${c}</b></button>`;
  const now = next(), places = placeRows(), chests = treasureCount(), hoard = group === 'treasures', market = group === 'bazaar', ware = wareCount();
  nav.innerHTML = link('next', 'What to Do Now', '') + link('keys', 'Your Key Items', held().length) + (openWorld() ? link('places', 'Places', `${places.filter(r => r.status !== 'locked').length}/${places.length}`) : '') + (chests[1] ? link('treasures', 'Treasures', chests.join('/'), chests[0] === chests[1]) : '') + link('bazaar', 'Bazaar', ware.join('/'), ware[0] === ware[1])
    + Object.entries(GROUPS).filter(([k]) => all[k].length).map(([k, [n]]) => { const [d, of] = count(all[k]); return link(k, n, `${d}/${of}`, d === of); }).join('');
  const plan = group === 'next', zones = plan ? now : group === 'keys' ? [{ name: 'Key Items You Have or Had', rows: keyRows() }] : group === 'places' ? [{ name: 'Places', rows: places }] : hoard ? treasureZones() : market ? wareZones() : all[group];
  const w = words.toLowerCase().split(/\s+/).filter(Boolean), text = (z, r) => [z.name, r.name, r.text, r.place, r.about, r.words, r.status === 'locked' ? r.needs : '', r.req ? [...mentions(req(r.req))].map(i => G().items[i]?.name).join(' ') : ''].join('\n').toLowerCase();
  const shown = zones.map(z => ({ ...z, all: z.rows, rows: z.rows.filter(r => (plan || !only || r.status === only) && w.every(x => text(z, r).includes(x))) })).filter(z => z.rows.length);
  head.querySelector('.states').hidden = plan || group === 'keys';
  head.querySelectorAll('[data-only]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.only === only); if (b.dataset.only === 'done') b.textContent = group === 'places' ? 'Been There' : hoard ? 'All Opened' : market ? 'Bought' : 'Done'; if (b.dataset.only === 'open') b.textContent = group === 'places' ? 'Can Go There' : market ? 'You Can Get These' : hoard && openWorld() ? 'Can Be Opened Now' : openWorld() ? 'Can Be Done Now' : 'To Do'; if (b.dataset.only === 'locked') b.textContent = market ? 'Loot Missing' : 'Not Possible Yet'; b.hidden = b.dataset.only === 'locked' && !openWorld() && !market; });
  const [d, of] = hoard ? chests : market ? ware : group === 'places' ? [places.filter(r => r.status === 'done').length, places.length] : count(all[group] || []);
  head.querySelector('p').textContent = plan ? '' : group === 'keys' ? `${held().length} Key Items` : group === 'places' ? `${d} of ${of} Visited` : `${d} of ${of} ${hoard ? 'Opened' : market ? 'Bought' : 'Done'}`;
  const ticks = head.querySelector('.checks'); ticks.hidden = !market;
  if (market && !ticks.contains(document.activeElement)) ticks.innerHTML = (randomized() ? tick('bazaar') : '') + tick('farm');
  const { kind, id } = showing(), sel = `${kind}:${id}`;
  ul.innerHTML = (plan && !w.length ? objective() : '') + shown.map(z => {
    const [done, n] = hoard ? [z.total - z.left, z.total] : count([{ rows: z.all }]), tally = plan ? z.of > z.all.length ? `${z.all.length} of ${z.of}` : '' : group === 'keys' || group === 'places' ? '' : market ? `${z.all.length}` : done === n ? hoard ? 'All Opened' : 'All Done' : `${done} of ${n}${hoard ? z.id === 'shiny' ? ' Picked Up' : ' opened' : ''}`;
    return `<li class="zone"><h3>${esc(z.name)}<span class="${!plan && !market && done === n && n ? 'full' : ''}">${tally}</span></h3></li>${z.rows[0].m && !plan ? `<li class="mates">${z.rows.map(r => memberCard(r, sel)).join('')}</li>` : z.rows.map(r => line(r, sel, z.rows.some(x => x.icon), plan)).join('')}${z.more && z.of > z.all.length ? `<li class="more"><button class="btn" data-act="group:${z.more}">Show All of Them</button></li>` : ''}`;
  }).join('') || (plan && !w.length ? '' : `<li class="empty">${words ? 'Nothing matches that filter.' : group === 'keys' ? 'No Key Items yet. They appear here as soon as you have one.' : only === 'done' ? 'Nothing done yet. Things are ticked off by themselves while the game is running.' : only === 'open' ? 'Nothing of this can be done right now.' : 'Nothing here.'}</li>`);
}
