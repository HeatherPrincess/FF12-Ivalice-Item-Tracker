// The right-hand panel: explains whatever is selected.
import { S, before, firsts, BARE, status, isDone, visited, met, regionOpen, areaOpen, shopOpen, wayTo, why, stock, seen, had, countNow, itemStats, statsAreReal, statsKnown, runName, price, licenses, prizes, chestsOf, chestsKnown, chestOpened, chestKey, hoardShown, insideShown, shownInside, sources, carriedBy, foeBook, foesKnown, waysOf, foeStats, levels, span, hereNow, beaten, fight,
  openWorld, randomized, isRevealed, label, waysTo, known, oneEach, alike, esc } from './store.js';
import { mentions, req, uses, check } from './logic.js';
import { finish, cidHasWrit, cidNeeds, objective, ownObjective } from './goals.js';
import { icon, portrait, sign, SIGNS } from './icons.js';
import { statTable, effectTable, gearTerms, letterTerms, brief } from './effects.js';
import { STEPS, TRAIL, stageOf } from './quests.js';
import { npcTitle, checkTitle, link, areaName, playTime, clueWhere, clueGo, waitingText, goodsByKind, range, several, middle, levelOf, bossKnown, bossName, BOSS_KIND, halted } from './words.js';
import { inArea, pips, tally, tallyHere, seenOpen, things, gilText, contents } from './treasures.js';
import { tick, isOn } from './switches.js';
import { memberPage } from './members.js';
import { twoLines, ROOM, NARROW } from './fit.js';
import { faces, userLine, usersHint, letters, jobChip } from './party.js';
import { hint, hintOf, explain, renderSide, sideOn } from './side.js';
import { giftsInside, markKnown, placeOf } from './map.js';
import { hasHints, heard, showMoogles, told, toldAbout, toldIn, toldOf, whatName } from './told.js';
import { showLoot, showFoes } from './enemies.js';
import { drops, steals, poaches, between, lootNow, oddsNow, modBox } from './chances.js';
import { defeats, lastDefeat, moment } from './log.js';
import { placesOf, chestRow, shopRow } from './whereis.js';
import { warePage, wares, missingLoot, helps, tells, unknown } from './bazaar.js';
import { USE } from './use.js';
import { helpOf, moveFor, moveFacts, termsOf, moveBrief } from './moves.js';
import { lootFacts } from './tables.js';
import { wayHtml, waysThere, onNet } from './travel.js';
import { licensePage } from './boards.js';
import { natureBox, natureRest, natureTerms } from './nature.js';
import { crystalPage, strahlPage, roadPage, glintPage, aroundHere, leadsTo } from './roads.js';
import { arrows } from './trail.js';
import { cap } from './caps.js';

const panel = document.getElementById('panel');
let current = { kind: 'home' };
export const showing = () => current;
let tell = () => {};
export const whenOpened = f => { tell = f; }; // main.js remembers the pages, to go back to them
// a mark on the map that stands for something with a page of its own opens that page, so that lists can light it up as well
function meant(kind, id) {
  if (kind !== 'dot') return [kind, id];
  const d = id, one = (d.npc?.rewards || []).map(r => G().checkById[r]).filter(c => c && !c.absent);
  if (d.kind === 'chest') return ['chest', `${d.area}:${d.i}`];
  if (d.kind === 'shop') return ['shop', d.npc.shop];
  if (d.kind === 'door') return ['area', d.door];
  if (d.kind === 'way' || d.kind === 'stone') return ['area', d.area];
  if (d.check && (d.kind !== 'mark' || visited(d.area) || isDone(d.check))) return ['check', d.check.id];
  return d.npc && one.length === 1 && !(d.npc.hints && hasHints()) ? ['check', one[0].id] : [kind, id];
}
export const pageKey = ({ kind, id }) => `${kind}:${kind === 'dot' ? [id.kind, id.area, id.p] : id ?? ''}`;
export function open(kind, id, keep) { [kind, id] = meant(kind, id); current = { kind, id }; asking = ''; render(); if (!keep) panel.scrollTop = 0; tell(); }
export function glance(id) { current = { kind: 'item', id, glance: true }; asking = ''; render(); panel.scrollTop = 0; } // opened by itself for a moment
export function settle() { if (current.glance) { delete current.glance; panel.querySelector('.glance')?.remove(); } } // the player wants to read it
let asking = ''; // the button that wants a second click
export function ask(act) { asking = act; render(); }

const G = () => S.G;
const h = (title, sub = '') => `<h2>${esc(title)}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}`;
// what it is, and its place on a line of its own: always two lines, so that everything below stays where it is from page to page
const inPlace = (what, a, or = '') => `<span class="spot">${what}</span><span class="spot${a && areaName(a).length > 39 ? ' long' : ''}" title="${a ? esc(areaName(a)) : ''}">${a ? link('area', a, areaName(a)) : or || '&nbsp;'}</span>`;
const sec = (title, body, help = '') => body ? `<h3>${esc(cap(title))}${help}</h3>${body}` : ''; // help: a (?)
const btn = (act, text, cls = '') => `<button class="btn ${cls}" data-act="${esc(act)}">${esc(cap(text))}</button>`;
const list = rows => rows.length ? `<ul class="rows">${rows.map(r => `<li>${r}</li>`).join('')}</ul>` : '';
export const itemRow = (id, n, price, who = '', facts = '', note = '') => { const i = G().items[id]; return i ? `<button class="item${facts ? ' wares' : ''}" data-go="item:${id}" data-item="${id}"${!i.stats && helpOf(i) ? ` title="${esc(helpOf(i))}"` : ''}>${icon(i, 24)}<span>${esc(i.name)}</span>${n > 1 ? `<b>${n}</b>` : ''}${facts ? `<span class="brief">${facts}</span>` : ''}${who}${price ? `<em>${price.toLocaleString('en-US')} gil</em>` : note ? `<em class="has">${note}</em>` : who && '<em></em>'}</button>` : `<span class="item"><span>${esc(id)}</span></span>`; };
// what a (?) explains at length: the words in gold, each with its meaning
const terms = l => `<dl class="terms">${l.map(([word, text, look]) => `<dt${look ? ` class="${look}"` : ''}>${esc(word)}</dt><dd>${esc(text)}</dd>`).join('')}</dl>`;
explain('gear', kind => terms(gearTerms(kind)));
explain('foe', () => terms(natureTerms()));
explain('move', id => terms(termsOf(G().items[id])));
explain('letters', () => terms(letterTerms()));
explain('chain', () => terms([['Chain', oddsNow().alwaysChain ? 'You have a mod that keeps your Chain going whatever you defeat.' : 'Defeat enemies of the same kind one after another. Another kind ends the Chain.'], ['Level 1', 'Reached after defeating 6 to 10 of them in a row.'], ['Level 2', 'After 12 to 20.'], ['Level 3', 'After 18 to 30.'],
  ['Loot', 'Picking up Loot slows the Chain down, unless you have a mod that prevents it.'], ['More Loot', 'Higher levels also give more pieces at once. Hover over a number to see how many.']]));
const letterHelp = l => l.some(facts) ? hintOf('letters', 'What the Letters Mean') : '';
// something that could spoil: one button on top shows it, and the same button in the same place hides it again
const toggle = (key, text) => { const on = isRevealed(key); return `<p class="toggle">${btn((on ? 'hide:' : 'reveal:') + key, on ? text.replace('Show', 'Hide').replace(/ anyway$/i, '') : text)}</p>`; };
const secret = (key, text, body, ask = '<p class="dim">Hidden so nothing is spoiled.</p>') => toggle(key, text) + (isRevealed(key) ? body() : ask);
// for what must not happen by accident: the first click only asks. "No" takes the place of the button, so a double click changes nothing
const careful = (act, text, question, yes, cls = '') => asking === act ? `<span class="sure" role="alertdialog" aria-label="${esc(question)}"><b>${esc(question)}</b><span>${btn('ask:', 'No')} ${btn(act, yes)}</span></span>` : btn('ask:' + act, text, cls);
const checkRow = c => { const s = status(c), t = s === 'done' ? [] : toldAbout(c.id); return `<button class="todo ${s}" data-go="check:${c.id}"><i></i><span>${esc(checkTitle(c))}</span>${t.length ? `<em title="A Moogle told you">${esc(t.map(whatName).join(', '))}</em>` : s === 'open' && openWorld() && before(c.req) ? `<em>${esc(cap(before(c.req)))}</em>` : ''}</button>`; };
// page: where the line stands. It leads to the place, or to the item if this is the page of the place already
const clueRow = (h, what, page = '') => { const go = [clueGo(h), h.item && `item:${h.item.id}`].find(x => x && x !== page); return `<button class="todo ${h.status}" ${go ? `data-go="${esc(go)}"` : ''}><i></i><span><b>${esc(what ? whatName(h) : clueWhere(h))}</b><small>${esc(what ? clueWhere(h) : h.region != null ? G().regions[h.region].name : '')}</small></span><em>Hint ${h.n}</em></button>`; };
// the same part on every page a hint speaks of, always right below the way to it
const moogleSaid = (hints, page, what = true) => sec('A Moogle Told You', list([...hints].sort((a, b) => (a.status === 'done') - (b.status === 'done')).map(h => clueRow(h, what, page))));

// ---------------------------------------------------------------- "what you need" trees
const line = (ok, body) => `<span class="need ${ok ? 'ok' : ''}"><i></i>${body}</span>`;
const many = (n, have) => n > 1 ? ` &times;${n} <em>(You Have ${Math.min(have, n)})</em>` : '';
const word = id => G().items[id] ? link('item', id, G().items[id].name) : esc(label(id));
const inWords = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
const through = p => /^Strahl$|<->/.test(G().places[p].short) ? G().places[p].label : G().places[p].short;
const shortly = l => l.length > 5 ? [...l.slice(0, 2), '\u2026', ...l.slice(-2)] : l;
// the easiest ways to something that is out of reach: only what is missing, with the places in between as a hint
function routes(text) {
  const all = waysTo(text), l = all.filter(w => w.need.size).slice(0, 3);
  return l.map((w, k) => {
    const names = w.path.slice(0, -1).map(through), last = w.path.length ? through(w.path[w.path.length - 1]) : '';
    const via = [...new Set(names)].filter(p => p !== last), acts = w.acts.map(a => label(a)).map(t => t[0].toLowerCase() + t.slice(1));
    const how = [via.length ? 'By way of ' + inWords(shortly(via).map(esc)) : '', acts.length ? 'On the way: ' + inWords(acts.map(esc)) : ''].filter(Boolean).join('. ');
    const body = [...w.need].map(([i, n]) => `<li>${line(false, word(i) + many(n, had(i)))}</li>`).join('') + (how ? `<li class="via">${how}.</li>` : '');
    return l.length > 1 ? `<li class="word">${k ? 'Or' : 'Either'}<ul>${body}</ul></li>` : body;
  }).join('');
}
// it is within reach already, but someone stands in the way
const doFirst = text => firsts(text).map(([t, b]) => (b ? link('boss', b, t) : esc(t)) + '.');
const firstDo = text => { const l = doFirst(text); return l.length ? `<p class="lead">${l.join(' ')}</p>` : ''; };
function tree(n) {
  if (n.kind !== 'item') return part(n);
  const inner = !n.ok && n.n === 1 && !G().items[n.id] && !waysTo(`I(${n.id})`)[0]?.need.has(n.id) ? routes(`I(${n.id})`) : ''; // not when all it takes is the thing itself
  return `<li>${line(n.ok, word(n.id) + many(n.n, n.have))}${inner ? `<ul>${inner}</ul>` : ''}</li>`;
}
function part(n) {
  if (!n.parts) return tree(n);
  if (n.kind === 'all') return n.parts.map(tree).join('');
  return `<li class="word">${line(n.ok, n.n > 1 ? `Any ${n.n} of These` : 'Any One of These')}<ul>${n.parts.map(tree).join('')}</ul></li>`;
}
const wayIn = text => { const t = routes(text); return t ? `<ul class="tree">${t}</ul>` : ''; };
// how to get to an area, or to a spot in it. need: what it takes when the app does not know the way there step by step
const lacks = text => wayIn(text.replace(/\|?\b[VN]\([^)]*\)/g, '')); // the words next to it already say what has to be seen or beaten
const howTo = (a, pos, need = '', title = 'How to Get Here', { show = '' } = {}) => sec(title, a && onNet(a) ? wayHtml(a, pos, lacks, { folded: true, show }) + (need && waysThere(a, pos).open.length && !(S.w && check(req(need), S.w)) ? `<p class="dim">What You Still Need:</p>${wayIn(need)}` : '') : openWorld() && need ? S.w && check(req(need), S.w) ? firstDo(need) : wayIn(need) : '');
const onlyOnce = () => sec('How to Get Here', `<p>You are only here in the Prologue of the original game.${openWorld() ? ' The Open World Randomizer skips it.' : ''}</p>`); // the Siege of Nalbina
const needs = text => { if (!openWorld()) return ''; const t = part(why(text)); return t ? `<ul class="tree">${t}</ul>` : ''; };

// ---------------------------------------------------------------- pages
function ending() { // what finishing an Open World seed takes
  const end = finish(), writ = end.steps[0];
  if (end.over) return '';
  const text = writ.have ? '' : cidHasWrit() ? '<p class="dim">You need a Writ of Transit. Cid in the Pharos has one, and another may be hidden somewhere. To fight him:</p>' : '<p class="dim">Find the Writ of Transit. In this seed it is hidden somewhere.</p>';
  return text + needs(!writ.have && cidHasWrit() ? cidNeeds() : 'AND(I(8070)|I(2118))');
}
function aim() { // the player's own words come first
  const own = ownObjective(), next = objective();
  if (!own && !openWorld() && next === 'Follow the Story') return '';
  return sec('Current Objective', `<p class="lead">${esc(own || next)}</p>${own && !finish().over ? `<p class="dim">To finish the game: ${esc(next)}.</p>` : ''}${openWorld() ? ending() : ''}<p>${btn('goals:', own ? 'Change It' : 'Write Your Own')}</p>`);
}
function moogleNews() {
  const open = told().filter(h => h.status === 'open'), news = waitingText();
  return (news ? `<p class="note">${news}</p>` : '') + (heard() ? list(open.slice(0, 6).map(h => clueRow(h, true))) + (open.length ? '' : '<p class="dim">Nothing they told you about is within reach right now.</p>') + `<p>${btn('view:hints', open.length > 6 ? `Show All ${open.length} Within Reach` : 'Show All Hints')}</p>` : news ? '' : '<p class="dim">The Moogles that sell maps give Hints in this seed. What they tell you is kept here.</p>');
}
// what an earlier save took back. again: for later, with what became of it since
function lostRows({ items = [], checks = [], beaten: won = [], rooms = {} }, again) {
  return [...items.map(x => Array.isArray(x) ? x : [x, 1]).filter(([i]) => G().items[i]).map(([i, n]) => again ? row2(G().items[i], { end: `Lost ${n}${countNow(i) ? `, You Have ${countNow(i)}` : ''}`, has: true }) : itemRow(i, n)), ...checks.map(c => G().checkById[c]).filter(Boolean).map(checkRow),
    ...won.map(b => G().bosses.find(x => x.id === b)).filter(Boolean).map(b => `<button class="place" data-go="boss:${b.id}"><span>${esc(bossName(b))}</span><em>${again && beaten(b) ? 'Defeated Again' : 'No Longer Defeated'}</em></button>`),
    ...Object.entries(rooms).filter(([a]) => G().areas[a]).map(([a, n]) => `<button class="place" data-go="area:${a}"><span>${n > 1 ? `${n} Treasures` : 'Treasure'} in ${esc(areaName(a))}</span><em>Closed Again</em></button>`)];
}
const fact = (name, value) => value ? `<span class="place still"><span>${name}</span><em>${esc(value)}</em></span>` : '';
function momentPage(t) { // a Game Over, a save from before, the end of the game: when, where and what was lost
  const m = moment(t); if (!m) return h('Game Over') + '<p class="dim">This is not part of this playthrough.</p>';
  const l = m.lost, back = l?.back, fell = m.cls === 'over', where = G().areas[m.a], r = where && G().regions[where.home];
  const rows = l ? lostRows(l, true) : [], gil = l?.gil ? `<span class="item"><span>${l.gil.toLocaleString('en-US')} gil</span></span>` : '';
  return h(m.title, where ? link('area', m.a, areaName(m.a)) : '') + (r ? `<p>${btn('focus:' + m.a, 'Show on Map')}</p>` : '')
    + sec('When It Happened', list([fact('Date', m.day), isOn('hours') && fact('Play Time', playTime(m.c)), back != null && m.c > back && fact('Play Time of the Save You Loaded', playTime(back) || 'The Start'), back != null && m.c - back > 59 && fact('Time You Lost', playTime(m.c - back))].filter(Boolean)))
    + (fell ? sec('What You Lost', list([...rows, gil].filter(Boolean)) || '<p class="dim">Nothing Was Lost.</p>') : m.cls === 'won' ? `<p>${btn('log:numbers', 'Show the Numbers of This Playthrough')}</p>` : '');
}
// an earlier save was loaded, after a defeat for example
function lostNote({ items, checks, beaten, chests = [], gil }) {
  const rooms = {}; for (const k of chests) { const a = k.split(':')[0]; rooms[a] = (rooms[a] || 0) + 1; }
  const rows = lostRows({ items, checks, beaten, rooms });
  return rows.length ? `<div class="note"><p>You loaded an earlier save, so what you found after it is gone until you find it again:</p>${list(rows)}${gil ? `<p>You also had ${gil.toLocaleString('en-US')} gil more.</p>` : ''}<p>${btn('run:ok', 'All Right')} ${btn('run:restore:' + S.run, 'No, Put It Back')}</p></div>` : '';
}
function home() {
  const L = S.live.data, a = L && Object.values(G().areas).find(e => e.mid === L.area);
  let out = '';
  if (a) out += h(a.name || 'Unknown Place', `You Are Here${G().regions[a.home] ? `, in ${link('region', a.home, G().regions[a.home].name)}` : ''}`) + `<p>${btn('focus:' + a.id, 'Show on Map')}</p>` + (inArea(a.id).length ? `<p class="here">${tallyHere(inArea(a.id))}</p>${pips(inArea(a.id), true)}` : '');
  else out += h(openWorld() ? 'Your Playthrough' : 'Still to Do', S.live.state === 'on' || halted() ? '' : S.live.state === 'start' ? 'A new game begins. Your items appear here after the opening scene.' : S.live.state === 'menu' ? (S.live.known === false ? S.live.message : 'The game is open. Load a save and your items appear here.') : 'Start the game to fill this in by itself, or tick things off by hand.');
  const n = S.notice;
  if (halted()) out = `<div class="note halt"><p class="bad">${halted()}</p><p>You are only looking at <b>${esc(runName(S.run))}</b>. Nothing in it changes, and ${esc(runName(S.tracked))} stays as you left it.</p><p>${btn('run:look:' + S.tracked, `Back to ${esc(runName(S.tracked))}`)} ${btn('runs:', 'More')}</p></div>` + out;
  else if (n) out += `<div class="note"><p>${n.new ? `This save is new to the app, so it keeps a checklist of its own: <b>${esc(runName(n.run))}</b>.` : `The save you loaded belongs to <b>${esc(runName(n.run))}</b>, so the app opened that playthrough.`}</p><p>${btn('run:ok', 'All Right')} ${btn('run:belongs:' + n.was, `No, It Belongs to ${esc(runName(n.was))}`)}</p></div>`;
  else if (S.lost) out += lostNote(S.lost);
  else if (S.runs.length > 1) out += `<p class="run">Playthrough: <button class="link" data-act="runs:">${esc(runName(S.run))}</button></p>`;
  if (S.seedInfo.unused && !openWorld() && !S.runs.some(r => r.mode === 'openworld')) out += '<p class="note">There is a randomizer seed in your game folder. As soon as you play it, it gets a playthrough of its own.</p>';
  const byRegion = G().regions.map(r => [r, r.checks.filter(c => status(c) === 'open')]).filter(x => x[1].length).sort((x, y) => y[1].length - x[1].length);
  const total = byRegion.reduce((s, x) => s + x[1].length, 0);
  out += aim();
  const notes = Object.entries(S.P.notes).filter(([i, t]) => G().items[i] && t.trim());
  out += sec('Your Notes', list(notes.slice(0, 8).map(([i, t]) => itemRow(i, 1, 0, '', esc(t)))) + (notes.length > 8 ? `<p class="dim">and ${notes.length - 8} More. In the Items Tab, choose With a Note to see them all.</p>` : ''));
  if (hasHints()) out += `<div class="news">${sec('From the Moogles', moogleNews())}</div>`;
  out += sec(a || openWorld() ? (openWorld() ? 'What You Can Do Now' : 'Still to Do') : '', ' ') + `<p class="lead"><b>${total}</b> ${openWorld() ? 'Things You Can Reach and Have Not Done Yet' : 'Rewards From People, Hunts and Quests Not Collected Yet'}</p>`;
  out += list(byRegion.map(([r, c]) => `<button class="place" data-go="region:${r.id}"><span>${esc(r.name)}</span><b>${c.length}</b></button>`));
  return out;
}

function region(id) {
  const r = G().regions[id], ok = regionOpen(r), order = { open: 0, locked: 1, done: 2 };
  let out = h(r.name, hereNow() && G().areas[hereNow()].home === r.id ? 'You Are Here' : r.req === null ? 'Only Visited During the Story' : !openWorld() ? '' : ok ? 'You Can Go Here Now' : 'You Cannot Get Here Yet');
  out += `<p>${btn('zone:' + id, 'Show on Map')}</p>` + (r.req === null ? onlyOnce() : howTo('r' + r.id, null, r.req)) + moogleSaid(told().filter(h => h.region === r.id && !h.check), 'region:' + id);
  out += sec('Things to Get', list([...r.checks].sort((a, b) => order[status(a)] - order[status(b)]).map(checkRow)) || '<p class="dim">Nobody here gives Key Items or rewards.</p>');
  const rooms = l => list(l.map(a => { const l = alike(a).flatMap(inArea); return `<button class="place ${alike(a).some(visited) ? 'been' : ''}" data-go="area:${a}"><span>${esc(G().areas[a].name || 'Unnamed')}</span>${l.length ? `<em><i class="gem"></i> ${tally(l)}</em>` : ''}</button>`; }));
  if (r.labels) {
    out += '<p class="dim">The game has no map of this maze. This one is drawn from its doors: red bars are gates, red hexagons the Gate Stones that open them, blue hexagons the Waystones.</p>';
    for (const [level] of r.labels) out += sec(level, rooms(r.rooms.filter(a => G().areas[a].level === level)));
  } else out += sec('Areas', rooms(r.rooms.flatMap(oneEach)));
  return out;
}

const way = side => cap(side.replace('-', ' ')).replace(' ', '-'); // North-East
const stays = s => s.seconds ? `for ${s.seconds} seconds` : 'until you touch it again';
function mazeWays(e) { // a room of the Great Crystal: its ways out by direction, its waystone or gate stone
  const row = (a, about) => `<button class="place" data-go="area:${a}"><span>${esc(G().areas[a].name)}</span><em>${about}</em></button>`;
  let out = sec('Ways Out', list([...e.exits.map(x => row(x.to[0], x.side + (x.gate ? ', Behind a Gate' : ''))), ...(e.way ? [row(e.way, 'With the Waystone')] : [])]));
  for (const x of e.exits) if (x.gate) out += `<p class="note">The gate in the ${way(x.side)} opens with the Gate Stone in ${link('area', x.gate, G().areas[x.gate].name)}, ${stays(G().areas[x.gate].stone)}.</p>`;
  if (e.stone) out += sec('Gate Stone Here', `<p>It opens the gate ${e.stone.opens.map(([a, side]) => `in the ${way(side)} of ${link('area', a, G().areas[a].name)}`).join(' and the one ')}, ${stays(e.stone)}.</p>`);
  return out;
}

function area(id) {
  const e = G().areas[id], all = alike(id), here = all.some(visited), shops = e.npcs.filter(n => n.shop != null).filter((n, i, l) => l.findIndex(x => x.shop === n.shop) === i), gifts = [...new Set(all.flatMap(giftsInside))], chests = all.flatMap(inArea);
  const r = G().regions[e.home];
  let out = h(e.name || 'Unnamed Place', r ? link('region', r.id, r.name) + (e.level ? ', ' + e.level : '') : '');
  out += `<p>${btn('visit:' + (all.find(visited) || id), here ? 'Visited' : 'I Have Been Here', here ? 'on' : '')} ${placeOf(id) ? btn('focus:' + id, 'Show on Map') : ''}</p>`;
  if (!all.includes(hereNow())) out += r?.req === null ? onlyOnce() : howTo(id, null, areaOpen(id) ? '' : wayTo(id));
  out += moogleSaid(toldIn(id).filter(h => h.chests), 'area:' + id);
  if (showMoogles() && G().moogles.includes(id)) out += sec('Hints', `<p>${waitingText(true) || 'Somebody here tells you every Hint you have earned.'}</p>`);
  out += sec('Merchants', list(shops.map(n => `<button class="place" data-go="shop:${n.shop}"><span>${esc(met(n.shop) ? npcTitle(n, id) : 'Undiscovered Merchant')}</span></button>`)));
  out += sec('Things to Get', list(gifts.map(checkRow)));
  const foes = new Map();
  for (const f of e.foes) for (const u of f.units) foes.set(u.name, [...foes.get(u.name) || [], u]);
  if (foes.size) out += sec('Enemies', here ? list([...foes].map(([n, l]) => `<button class="place" data-go="foe:${esc(n)}@${id}"><span>${esc(n)}</span><em>Level ${levelOf(l)}</em></button>`)) : `<p class="dim">${foes.size} kind${foes.size > 1 ? 's' : ''} of Enemy. Their names appear once you have been here.</p>`);
  if (chests.length) out += sec('Treasures', `<p>${tally(chests)}</p>${pips(chests, true)}` + (hoardShown(id) ? list(chests.map(t => `<button class="place" data-go="chest:${t.a}:${t.i}"><span>${esc(contents(t.c))}</span><em>${t.status === 'done' ? 'Opened' : ''}</em></button>`)) : ''));
  out += aroundHere(id, { sec, list });
  if (e.level) return out + mazeWays(e);
  const ways = [...new Set(e.exits.flatMap(x => x.to))].filter(a => G().areas[a] && a !== id);
  const inside = Object.values(G().areas).filter(x => x.doors?.some(d => d[0] === id)).map(x => x.id);
  out += sec('Leads To', list(leadsTo(id, [...ways, ...inside])));
  return out;
}

function given(c) { // what a check hands over
  const p = prizes()?.[c.id];
  if (!p) return isDone(c) ? '' : `<p class="dim">${randomized() ? 'The reward is random. Start the game once while the app is open, then you can look it up here.' : 'No item reward.'}</p>`;
  const what = () => list([...p.items.map(([i, n]) => itemRow(i, n)), ...(p.gil ? [`<span class="item"><span>${p.gil} gil</span></span>`] : [])]);
  const t = toldAbout(c.id);
  return isDone(c) ? what() : secret(c.id, t.length ? 'Show Everything You Get' : 'Show the Reward Anyway', what, t.length ? '' : undefined);
}
function checkPage(id) {
  const c = G().checkById[id], s = status(c), w = c.spot, e = w && G().areas[w.area];
  const npc = e?.npcs.find(n => n.rewards?.includes(id));
  let out = h(checkTitle(c), { done: 'Done', open: openWorld() ? 'You Can Do This Now' : 'Not Done Yet', locked: 'Not Possible Yet' }[s]);
  out += `<p>${btn('done:' + id, isDone(c) ? 'Done' : 'Mark as Done', isDone(c) ? 'on' : '')} ${c.place != null ? btn('spot:' + id, 'Show on Map') : ''}</p>`;
  const steps = s === 'open' ? doFirst(c.req) : [], trail = TRAIL[id], stage = s !== 'done' && stageOf(id, S.live.data);
  const clan = ['8071', 'Clan Hall'].some(x => mentions(req(c.req)).has(x));
  const told = STEPS.get(id);
  if (trail) steps.push(...trail.map(t => `${t === stage ? '<b class="now">Now:</b> ' : ''}${esc(t[3])} <button class="link" data-go="area:${t[1]}">${esc(G().areas[t[1]].name)}</button>`));
  else if (told) { if (!steps.some(x => x.includes(told.text.replace(/\.$/, '')))) steps.push(esc(told.text)); }
  else if (c.hunt) {
    const taken = openWorld() && !clan; // a new game of the randomizer starts with these bills accepted and the marks waiting
    if (taken) steps.push('The bill is already accepted. You do not have to meet the client first.');
    else steps.push(clan ? `Take the bill from ${visited('rbn_a14') ? 'Montblanc' : 'the Clan leader'} in the ${link('area', 'rbn_a14', 'Clan Hall')}, Rabanastre.` : 'Take the bill from a Notice Board in a tavern.');
    const client = `the client${npc ? `, ${esc(npcTitle(npc, w.area))},` : ''} in ${w ? link('area', w.area, areaName(w.area)) : esc(c.area)}`;
    if (!taken) steps.push(`Speak to ${client}.`);
    const at = c.lair.areas;
    const mark = G().bosses.find(b => b.check === c.id);
    steps.push(`Defeat ${mark ? link('boss', mark.id, c.hunt) : esc(c.hunt)}${at.length ? ` in ${at.slice(0, 3).map(a => link('area', a, areaName(a))).join(' or ')}` : ''}.`);
    steps.push(taken ? `Speak to ${client} for the reward.` : 'Return to the client for the reward.');
  } else if (npc) steps.push(`Speak to ${esc(npcTitle(npc, w.area))} in ${link('area', w.area, areaName(w.area))}.`);
  else if (w) steps.push(`Happens in ${link('area', w.area, areaName(w.area))}.`);
  else if (c.place != null) steps.push(`Somewhere in ${link('region', c.place, G().regions[c.place].name)}.`);
  out += sec('What to Do', steps.length > 1 ? `<ol>${steps.map(x => `<li>${x}</li>`).join('')}</ol>` : `<p>${steps[0] || 'Nothing is known about this one.'}</p>`);
  if (told) {
    const at = !trail && (told.at || w?.area);
    out += (at ? list([`<button class="place" data-go="area:${at}"><span>${esc(areaName(at))}</span></button>`]) : '') + `<p class="dim">Part of <button class="link" data-act="group:${told.list}">${esc(told.name)}</button></p>`;
  }
  const n = needs(c.req), mark = c.hunt && G().bosses.find(b => b.check === c.id);
  if (s !== 'done') { // where to go: to the mark first, as long as it is alive, then to the one who pays
    const place = stage ? stage[1] : told?.at || w?.area, name = place && areaName(place), at = stage ? stage[2] : trail ? trail[0][2] : place === w?.area ? w?.pos || npc?.pos : told?.pos;
    if (mark && !beaten(mark)) out += howTo(mark.area, spotOf(mark), '', 'How to Get to the Mark', { show: 'fight:' + mark.id });
    if (place) out += howTo(place, at, '', c.hunt ? 'How to Get to the Client' : 'How to Get Here');
    else if (c.place != null && !c.hunt) out += howTo('r' + c.place);
  }
  out += moogleSaid(toldAbout(id), 'check:' + id);
  if (openWorld()) out += sec('What You Need', n || '<p class="dim">Nothing. It is open from the start.</p>');
  else if (c.req) { const ids = [...mentions(req(c.req))].filter(x => G().items[x]?.cat === 'Key'); if (ids.length) out += sec('Key Items Used', list(ids.map(x => itemRow(x)))); }
  return out + sec('Reward', given(c));
}

function sourceRow(s, id, here = true) { // here: in this playthrough, not in the original game
  if (s.check) return `<button class="todo ${status(s.check)}" data-go="check:${s.check.id}"><i></i><span>${esc(checkTitle(s.check))}</span></button>`;
  const two = (go, a, b) => `<${go ? `button data-go="${go}"` : 'span'} class="place two"><span>${esc(a)}${b ? `<small>${esc(b)}</small>` : ''}</span></${go ? 'button' : 'span'}>`;
  if (s.who) return two('', `Brought Along by ${s.who}`, 'When They Join the Party for the First Time');
  if (s.gift) return two(`area:${s.at[0]}`, cap(s.gift.how), areaName(s.at[0]) + (s.at.length > 1 ? ` and ${s.at.length - 1} More Place${s.at.length > 2 ? 's' : ''}` : ''));
  const armlet = 'Only with the Diamond Armlet On';
  if (s.stage) { const c = openWorld() && G().checks.find(c => c.traits.includes(`Trial${Math.ceil(s.stage / 10)}0`)); return two(c ? 'check:' + c.id : '', `Treasure in the Trials, Stage ${s.stage}`, s.rare ? armlet : openWorld() ? '' : 'Trial Mode, on the Title Screen'); }
  if (s.area && !here) return s.rare ? two(`area:${s.area}`, `Treasure in ${areaName(s.area)}`, armlet) : `<button class="place" data-go="area:${s.area}"><span>Treasure in ${esc(areaName(s.area))}</span></button>`;
  return s.area ? chestRow(s) : shopRow(s.shop, met(s.shop) && id);
}

const RANK = ['drop4', 'drop0', 'steal0', 'poach0', 'drop1', 'steal1', 'poach1', 'drop2', 'steal2', 'drop3']; // the likeliest first
const byRank = (a, b) => (RANK.indexOf(a) + 1 || 99) - (RANK.indexOf(b) + 1 || 99);
// one way to get an item, in a few words: "40\u201355% drop"; odds: the chances of a drop that needs a key item
const how = (k, odds) => k.includes(':') ? `${odds?.length ? between(odds) + ' Drop' : 'Drop'} With the ${label(k.split(':')[1])}`
  : k.startsWith('drop') ? between(drops(k).map(x => x[0])) + ' Drop' : k.startsWith('steal') ? `${steals(k)[0]}% Steal` : `${poaches(k)[0]}% Poach`;
function recipe(w, id) { // id: the item this is about. It is known already
  const { i, ...r } = w, get = x => x[0] === id || tells(w) ? itemRow(...x) : unknown;
  return `<div class="recipe"><b>${link('ware', i, r.name)}</b><em>${r.gil} gil</em>${r.needs.length ? `<span>Sell</span><div>${r.needs.map(x => itemRow(x.id, x.n)).join('')}</div>` : '<span>Sold once you have talked to merchants or read Notice Boards often enough.</span>'}<span>Get</span><div>${[...new Set(r.gives.map(get))].join('')}</div></div>`;
}
function nowhere(i) { // nothing hands it out: that is an answer too, once everything has been looked through
  const k = known();
  if (k === 'goods') return 'No quest, treasure, enemy or party member has it. Only a merchant could: what they sell is known once the game has run while the app is open.';
  if (!k) return 'The app has not found a place for it. It cannot read everything your randomizer changed.';
  if (!randomized()) return 'Nothing in the original game hands it out: no quest, treasure, merchant, enemy, Bazaar recipe or scene.';
  return `It is nowhere in this seed: no quest, treasure, merchant, enemy, Bazaar recipe or party member has it.${i.cat === 'Gambit' ? ' The Gambits you own are in the menu of the game; the app cannot read those.' : ''}`;
}
const long = (rows, n) => list(rows.slice(0, n)) + (rows.length > n ? `<details><summary>${rows.length - n} More</summary>${list(rows.slice(n))}</details>` : '');
function ways(id, src, known) { // everything that hands out an item, without what the page shows already
  const foes = foesKnown() ? carriedBy(id).filter(f => !known.foes.has(f.name)) : [], made = foesKnown() ? wares().filter(r => r.gives.some(x => x[0] === id) && !known.made.includes(r)) : [];
  if (!src.length && !foes.length && !made.length) return known.rows.length || known.made.length ? '' : `<p class="dim">${nowhere(G().items[id])}</p>`;
  const row = f => {
    const been = f.areas.filter(visited), what = [...f.hows].sort(byRank).map(k => how(k, f.odds[k])).join(', '), a = been[0] || f.areas[0], more = f.areas.length - 1;
    return `<button class="place two" data-go="${been.length ? `foe:${esc(f.name)}@${been[0]}` : `area:${a}`}"><span>${been.length ? esc(f.name) : 'Unknown Enemy'}<small>${esc(areaName(a))}${more ? ` and ${more} More Place${more > 1 ? 's' : ''}` : ''}</small></span><em>${esc(what)}</em></button>`;
  };
  const best = f => Math.min(...f.hows.map(k => RANK.indexOf(k) + 1 || 99)), sorted = [...foes].sort((a, b) => b.areas.some(visited) - a.areas.some(visited) || best(a) - best(b));
  return long(src.map(s => sourceRow(s, id)), 12) + (made.length ? `<h4>Bazaar</h4>${list(made.map(r => recipe(r, id)))}` : '') + (foes.length ? `<h4>Enemies</h4>${long(sorted.map(row), 8)}` : '');
}
// where it is: first what the player knows, then everything else behind a button
function whereIs(id, key, have) {
  const src = sources(id), known = placesOf(id, src), some = known.rows.length || known.made.length, orig = src ? [] : sources(id, true);
  let out = some ? long(known.rows, 8) + (known.made.length ? `<h4>Bazaar</h4>${list(known.made.map(r => recipe(r, id)))}` : '')
    : `<p class="dim">${have ? 'The app does not know where you got it.' : seen(id) ? 'The app does not know where you saw it.' : 'You have not seen it anywhere yet.'}</p>`;
  if (src) {
    const more = ways(id, known.rest, known), hidden = key && !have && !isRevealed('src:' + id); // where a key item is can spoil a whole run
    if (hidden) out += `<p class="toggle">${careful('reveal:src:' + id, 'Show Where It Is', id === '8070' ? 'This gives away how to finish the game. Really show it?' : 'This gives away the exact place. Really show it?', 'Yes, Show It')}</p>`;
    else if (more || !have) out += toggle('src:' + id, some ? 'Show Every Other Place' : 'Show Where It Is') + (isRevealed('src:' + id) ? more || '<p class="dim">There is no other place.</p>' : '');
  }
  return sec('Where It Is', out) + (orig.length ? sec('Where It Is in the Original Game', '<p class="dim">Your randomizer has probably moved it.</p>' + list(orig.slice(0, 8).map(s => sourceRow(s, id, false)))) : '');
}

const zoneOf = g => G().places[g] && G().regions.find(r => r.name === G().places[g].zone)?.id; // the region a place of the Randomizer lies in
function item(id) {
  const i = G().items[id], key = i.cat === 'Key', have = had(id), now = countNow(id), stats = itemStats(i), lics = licenses(i);
  const known = statsKnown(id);
  const [line6, whoTitle] = [userLine(i), i.stats || i.act == null ? 'Who Can Use It' : 'Who Can Learn It'];
  // below the characters only the name of the license, so that nothing moves from item to item; its boards come after the stats
  const chips = l => `<div class="jobs">${l.jobs.length === 12 ? '<span>Every Job</span>' : l.jobs.map(jobChip).join('') || '<span class="none">On No License Board</span>'}</div>`;
  const who = line6 && line6 + `<div class="lic">${lics.map(l => `<p><b>${esc(l.name)}</b>${letters(l)}, ${l.lp} LP</p>`).join('') || '<p>No License Needed</p>'}</div>`;
  const whoHelp = who && hint(usersHint(i.act == null ? 'Item' : id[0] === '3' ? 'Magick' : 'Technick'));
  side = who && { what: 'who', key: id, title: whoTitle, help: whoHelp, body: who };
  let out = `${who ? '<div class="intro">' : ''}<div class="title">${portrait(i)}<div>${h(i.name, id === BARE ? 'Always There, Whenever No Weapon Is Equipped' : now ? `You Have ${now}` : have ? (S.live.data ? 'Used, Sold or Handed Over' : 'Found') : S.P.known?.includes(id) ? 'You Had It, but Lost It Again' : seen(id) ? 'You Have Seen It, but Never Had It' : 'Not Found Yet')}</div></div>`;
  if (helpOf(i)) out += `<p class="desc">${esc(helpOf(i))}</p>`;
  if (who) out += '</div>';
  const use = USE[id], told = use && key && (openWorld() || have); // outside of Open World this would tell the story
  if (openWorld() && i.hint && (!use || id === '2118')) out += `<p class="desc hint">${esc(i.hint)}</p>`;
  const lost = S.live.data && !key && have && !now ? `<p>${btn('have:' + id, 'I Lost It, Take It Off My List')}</p>` : '';
  if (!who) out += lost;
  if ((!S.live.data || key) && id !== BARE) out += `<p>${key ? careful('have:' + id, have ? 'I Have This' : 'I Found This', have ? 'Take it off your list?' : 'Did you really find it?', have ? 'Yes, Take It Off' : 'Yes, I Found It', have ? 'on' : '') : btn('have:' + id, have ? 'I Have This' : 'I Found This', have ? 'on' : '')}${have && !key ? ` ${btn('less:' + id, '\u2212')} ${btn('more:' + id, '+')}` : ''}</p>`;

  const license = lics.length ? sec(lics.length > 1 ? 'License Needed, Any of These' : 'License Needed', lics.map(l => `<p><b>${esc(l.name)}</b>${letters(l)}, ${l.lp} LP</p>${chips(l)}`).join('')) : stats && stats.kind !== 'ammo' ? sec('License Needed', '<p class="dim">None: everybody can use it.</p>') : '';
  const jobs = lics.length ? sec('Jobs with This License', lics.map(l => (lics.length > 1 ? `<p><b>${esc(l.name)}</b></p>` : '') + chips(l)).join('')) : ''; // where its name stands on the same page already
  if (who) out += `<div class="${sideOn('who') ? 'inpage' : ''}">${sec(whoTitle, who, whoHelp)}</div>`;
  const cost = stats ? id !== BARE && stats.price : i.price, money = [['Sells For', i.sell], ['Price', cost]].filter(x => x[1]).map(([n, v]) => `${n} <b>${v.toLocaleString('en-US')} gil</b>`).join(', ');
  const bill = help => help || money ? `<p class="price">${help}<span>${money}</span></p>` : ''; // what the words above it mean, and the price
  if (stats) {
    const real = statsAreReal();
    if (!real) out += `<p class="note">These are the original values. Your randomizer may have changed them. The app needs the files your randomizer made to show the real ones; see Options.</p>`;
    const off = real && !known, words = hintOf('gear', 'What These Words Mean', stats.kind);
    out += `<div class="gear-facts ${real ? '' : 'faded'}">${statTable(stats, off)}${effectTable(stats, off)}${off ? `<p class="price">${words}</p>` : bill(words)}</div>`;
    if (off) out += `<p class="dim">Its stats appear once you find it or see it in a shop or a treasure.</p>`;
    if (real && !seen(id) && randomized() && !isRevealed('stats') && !shownInside(id)) out += toggle('stats:' + id, 'Show Its Stats Anyway');
  } else if (moveFacts(i)) out += `<div class="gear-facts">${moveFacts(i)}${bill(hintOf('move', 'What These Words Mean', id))}</div>`;
  else if (lootFacts(i)) out += `<div class="gear-facts">${lootFacts(i)}</div>`;
  else out += bill('');
  if (who) out += lost;
  out += modBox(moveFor(i)?.way);
  out += !who ? license : !sideOn('who') ? jobs : `<div class="onmap">${license}</div><div class="inpage">${jobs}</div>`;

  if (id !== BARE) out += whereIs(id, key, have) + moogleSaid(toldOf(id), 'item:' + id, false);
  if (told) out += sec('Where to Use It', `<p>${esc(use[0])}</p>` + use.slice(1).filter(a => G().areas[a]).map(a => { const w = onNet(a) && wayHtml(a, null, lacks, { show: 'focus:' + a }); return w ? `<details class="way route-of place-of"><summary><span>${esc(areaName(a))}</span></summary><p><button class="link" data-go="area:${a}">More About This Place</button></p>${w}</details>` : list([`<button class="place" data-go="area:${a}"><span>${esc(areaName(a))}</span></button>`]); }).join(''));
  if (key || uses(id, G().logic, G().checks).direct.length) {
    const u = uses(id, G().logic, G().checks), places = [...new Set(u.opens.flatMap(r => r.gives))].filter(g => !['Hunt', 'Esper', 'Trophy', 'Jovy', 'Guest', 'HuntClubKill', 'HuntClubStart', 'Victory'].includes(g));
    if (openWorld() && places.length) out += sec('Helps You To', list(places.map(g => { const w = S.w.got.has(g) ? '' : wayIn(`I(${g})`); return w ? `<details class="way"><summary class="need"><i></i>${esc(label(g))}</summary>${w}</details>` : `<span class="need ok way"><i></i>${zoneOf(g) != null ? link('region', zoneOf(g), label(g)) : esc(label(g))}</span>`; })));
    out += sec('Used For', list(u.direct.slice(0, 40).map(c => checkRow(c))) + (u.direct.length > 40 ? `<p class="dim">and ${u.direct.length - 40} More</p>` : ''));
  }
  if (id === BARE) return out;
  const goods = foesKnown() ? wares().filter(r => r.needs.some(x => x.id === id)) : [];
  if (goods.length) out += sec('Used in the Bazaar For', list(goods.map(r => recipe(r))));
  return out + sec('Your Note', `<textarea data-note="${id}" rows="2" placeholder="Write Anything You Want to Remember">${esc(S.P.notes[id] || '')}</textarea>`);
}

const facts = x => !x.stats ? moveBrief(x, 18) : statsAreReal() && statsKnown(x.id) ? brief(itemStats(x), 18) : '';
const row2 = (x, o) => `<button class="item two" data-go="item:${x.id}" data-item="${x.id}"${!x.stats && helpOf(x) ? ` title="${esc(helpOf(x))}"` : ''}>${icon(x, 24)}<span class="both">${twoLines(x.name, facts(x), o)}</span></button>`;
const ware = (x, cost = 0, room = ROOM) => row2(x, { faces: x.id[0] === '1' || x.act != null ? faces(x) : '', end: cost ? `${cost.toLocaleString('en-US')} gil` : '', room }); // with its stats and who can use it
const owned = l => list(l.map(x => { const n = x.id[0] === '1' ? countNow(x.id) : had(x.id); return row2(x, { end: n ? n > 1 ? `You Have ${n}` : 'You Have It' : '', has: true }); })); // with its stats and how many one has
function sale(l, short, room) { // short: under small headings, even if there is only one kind
  const kinds = goodsByKind(l);
  return kinds.map(([n, l]) => (kinds.length > 1 || short ? `<h4>${n}</h4>` : '') + list(l.map(x => ware(x, price(x), room)))).join('');
}
function shop(i) {
  const s = G().shops[i], k = met(i), st = stock(i), at = s.at[0], e = G().areas[at], n = e?.npcs.find(x => x.shop === i);
  let out = `<div class="title${s.route ? ' flight' : ''}">${sign(s.sign, 44)}<div>${h(k ? s.name : 'Undiscovered Merchant', inPlace(SIGNS[s.sign] + (s.route ? ` on Flights Between ${esc(s.route)}` : ''), at))}</div></div>`;
  out += `<p>${btn('met:' + i, k ? 'Talked to Them' : 'I Talked to Them', k ? 'on' : '')} ${e?.home != null ? btn('focusshop:' + i, 'Show on Map') : ''}</p>`;
  const way = at ? howTo(at, n?.pos, openWorld() && !shopOpen(s, at) ? s.req ?? wayTo(at) : '') : '';
  if (!k) return out + '<p class="dim">Their name and stock appear once you have talked to them.</p>' + way;
  out += forBazaar(st.now);
  const goods = st.now.map(x => G().items[x]).filter(Boolean), gear = goods.filter(x => x.id[0] === '1'), plain = goods.filter(x => x.id[0] !== '1'), two = gear.length && plain.length;
  if (two) side = { what: 'goods', key: i, title: plain.every(x => x.act != null) ? 'Magicks and Technicks' : plain.some(x => x.act != null) ? 'Items and Magicks' : 'Items', body: sale(plain, true, NARROW) };
  out += sec('For Sale', (two ? sale(gear, true) + `<div class="${sideOn('goods') ? 'inpage' : ''}">${sale(plain, true)}</div>` : sale(goods)) || (st.known ? '<p class="dim">Nothing yet.</p>' : '<p class="dim">The goods are random. They appear here once the game has run while the app is open. Until then you can add what you see yourself.</p>'), letterHelp(goods));
  if (!st.known) out += `<p>${btn('stock:' + i, 'Add an Item They Sell')}</p>`;
  if (st.later.length) out += sec('Later in the Story', secret('shop:' + i, 'Show Later Goods', () => list(st.later.map(x => itemRow(x))), `<p class="dim">${st.later.length} more Item${st.later.length > 1 ? 's' : ''} later in the story.</p>`));
  return out + way;
}

function chest([a, i]) {
  const c = chestsOf(a)[i], o = chestOpened(a, c), k = chestKey(a, c);
  let out = h('Treasure', link('area', a, areaName(a))) + `<p>${seenOpen(a, c) ? '<b class="state">Opened</b>' : btn(`chest:${a}:${i}`, o ? 'Opened' : 'Mark as Opened', o ? 'on' : '')} ${btn(`hoard:${a}:${i}`, 'Show on Map')}</p>`;
  if (!chestsKnown()) return out + '<p class="dim">The contents are random. The app needs the files your randomizer made to look them up; see Options.</p>' + howTo(a, G().areas[a].chests[i]?.pos);
  const way = howTo(a, c.pos || G().areas[a].chests[i]?.pos, openWorld() ? G().areas[a].chestReq?.[c.off] : '');
  const some = c.gilChance < 100, items = some ? things(c.items).map(x => G().items[x]) : [], rare = some ? things(c.rare).map(x => G().items[x]) : [], once = c.flag === 255 ? ', and it comes back' : ', one time only';
  const gil = n => `<p class="odd">${c.gilChance}% for ${gilText(c, n).startsWith('up') ? 'gil ' + gilText(c, n).replace(' gil', '') : gilText(c, n)}`, goods = l => list(l.map(x => ware(x))), same = items.length === rare.length && items.every(x => rare.includes(x));
  const what = () => sec('Contents', goods(items) + (some ? `<p class="odd">${100 - c.gilChance}% for ${items.length > 1 ? 'one of these Items' : 'the Item'}${once}.</p>` : '') + (c.gilChance ? `${gil(0)}${some ? '' : once}.</p>` : '')
    + (c.spawn < 100 ? `<p class="odd">The treasure is there ${c.spawn}% of the time.</p>` : ''), letterHelp([...items, ...rare]))
    + sec('With the Diamond Armlet', (same && some ? '<p class="odd">The same.</p>' : goods(rare)) + (c.gilChance && c.gil[1] !== c.gil[0] ? `${gil(1)}.</p>` : ''));
  const ticks = `<div class="ticks one">${tick('been')}${tick('hoards')}</div>`, wait = isOn('been') ? 'You see it here once you have been to this place.' : 'Hidden so nothing is spoiled.';
  return out + (o || hoardShown(a) ? ticks + what() : toggle('chest:' + k, 'Show the Contents Anyway') + ticks + (insideShown(a, c) ? what() : `<p class="dim">${wait}</p>`)) + (o ? '' : way);
}

const SHEET = [[['atk', 'Attack'], ['def', 'Defense'], ['mres', 'Magick Resist'], ['eva', 'Evade'], ['exp', 'EXP'], ['lp', 'LP'], ['cp', 'Clan Points']], [['hp', 'HP'], ['mp', 'MP'], ['str', 'Strength'], ['mag', 'Magick Power'], ['vit', 'Vitality'], ['spd', 'Speed'], ['gil', 'Gil']]]; // two boxes like on the page of a weapon, always with every row
function sheet(groups) { // [{ a, u }] -> their stats, from the weakest to the strongest
  const st = groups.map(g => foeStats(g.a, g.u)).filter(Boolean);
  const box = (l, first = '') => `<dl class="stats">${first}${l.map(([k, n]) => { const v = st.map(x => x[k]), o = v.some(x => x[1]) ? '' : ' class="none"'; return `<dt${o}>${n}</dt><dd${o} title="${range(span(v))}">${several(v)}</dd>`; }).join('')}</dl>`, units = groups.map(g => g.u);
  return st.length ? `<div class="twin${foesKnown() ? '' : ' faded'}${middle() ? '' : ' ranges'}">${box(SHEET[0], `<dt>Level</dt><dd title="${range(levels(units))}">${levelOf(units)}</dd>`)}${box(SHEET[1])}</div>` : '';
}
const nature = (groups, words) => `<div class="gear-facts">${sheet(groups)}${natureBox(groups)}${words ? `<p class="price">${hintOf('foe', 'What These Words Mean')}</p>` : ''}</div>`; // three boxes
const NO_FILES = '<p class="note">These are the original values. For the ones in your game the app needs the files your randomizer made; see Options.</p>';
// the chances as a small table: one column for each chain level, or for stealing with and without Thief's Cuffs
function oddsTable(title, heads, rows, on = -1, help = '') { // rows: [item id, [[percent, hint], ...]]
  if (!rows.length) return '';
  const cells = (l, tag, f) => l.map((x, i) => `<${tag} class="${i === on ? 'now' : ''}" ${x[1] ? `title="${esc(x[1])}"` : ''}>${f(x)}</${tag}>`).join('');
  return `<h4>${title}${help}</h4><div class="odds" style="--n:${heads.length}">${heads.length > 1 ? `<div class="heads"><span></span>${cells(heads, 'i', x => x[0])}</div>` : ''}${list(rows.map(([id, l]) => `<div class="loot">${itemRow(id)}${cells(l, 'em', x => x[0] + '%')}</div>`))}</div>`;
}
const CHAIN = [['No Chain', 'You have not beaten several of them in a row yet'], ['Lv 1', 'Chain Level 1'], ['Lv 2', 'Chain Level 2'], ['Lv 3', 'Chain Level 3, the Highest']];
function chainNow() {
  const l = oddsNow();
  if (l.dropAll) return '';
  return l.chain > 1 ? `<p>Your chain right now: ${l.chain} in a row${l.level ? `, level ${l.level}` : ', no level yet'}.</p>` : '';
}
function carries(all, key, chains) { // all: [[way, item id, chances], ...]; chains: whether there are enough of them for a chain
  const of = (start, chance) => { const seen = new Set(); return all.filter(([k]) => k.startsWith(start) && !k.includes(':')).sort((a, b) => byRank(a[0], b[0])).filter(([k, id]) => !seen.has(k + id) && seen.add(k + id)).map(([k, id]) => [id, chance(k)]); };
  const special = [...new Map(all.filter(([k]) => k.includes(':')).map(x => [x[0] + x[1], x])).values()];
  const what = () => {
    const steal = of('steal', k => steals(k).map(n => [n]).slice(0, oddsNow().stealAll ? 1 : 2)), drop = of('drop', k => chains ? drops(k) : drops(k).slice(0, 1));
    return oddsTable('Drops', chains ? CHAIN : [''], drop, chains ? lootNow().level ?? -1 : -1, chains && !oddsNow().dropAll ? hintOf('chain', 'How Chains Work') : '') + (drop.length && chains ? chainNow() : '') + (drop.length ? modBox('drop') : '')
      + oddsTable('Steal', oddsNow().stealAll ? [''] : [['Normal', 'Only one of them each time'], ["Thief's Cuffs", 'Each one has its own chance, so several can drop at once']], steal)
      + (steal.length ? modBox('steal') : '')
      + oddsTable('Poach', [''], of('poach', k => poaches(k).map(n => [n])))
      + (special.length ? '<h4>Drops With a Key Item</h4>' + list(special.map(([k, id, odds]) => `<div class="loot">${itemRow(id)}<em>${odds?.length ? `${between(odds)}, ` : ''}${esc(label(k.split(':')[1]))}</em></div>`)) : '');
  };
  return all.length ? sec('What It Carries', showLoot() ? what() : secret(key, 'Show What It Carries', what)) : '';
}
function record(name) { // how often it was defeated
  const r = defeats(name); if (!r) return '';
  return sec('Your Record', `<dl class="stats"><dt>Defeated</dt><dd>${r.n >= 254 ? 'More Than 253' : r.n}</dd>${r.first ? `<dt>First</dt><dd>${lastDefeat(r.first)}</dd>` : ''}${r.last ? `<dt>Last</dt><dd>${lastDefeat(r.last)}</dd>` : ''}</dl>${r.others.length ? `<p class="dim">The game counts it together with ${esc(r.others.slice(0, 3).join(', '))}.</p>` : ''}`);
}
const forBazaar = (ids, always) => { // loot that is still missing for goods in the Bazaar, and what it is for; always: also when there is none
  if (!helps()) return '';
  const l = [...new Set(ids)].filter(i => missingLoot().has(i)), goods = w => { const more = w.length > 2 ? ` and ${w.length - 2} More` : ''; return w.slice(0, 2).map((x, n, t) => `<span class="nb">${link('ware', x.i, x.name)}${n < t.length - 1 ? ',' : more}</span>`).join(' '); };
  return l.length || always ? sec('Needed for the Bazaar', list(l.map(i => `<div class="lootfor">${itemRow(i)}<p>For ${goods(missingLoot().get(i))}</p></div>`)) || '<p class="dim">None</p>') : '';
};
function foe(id) { // its name, or name@area: the numbers there. The same enemy is often much stronger elsewhere
  const [name, at] = id.split('@'), f = foeBook().get(name), groups = f?.groups || [], spots = [...new Set(groups.map(g => g.a))];
  const a = spots.length === 1 ? spots[0] : [at, hereNow()].find(x => spots.includes(x)), near = a ? groups.filter(g => g.a === a) : groups;
  if (!f || !showFoes() && !spots.some(visited)) return h('Unknown Enemy') + '<p class="dim">Its name, stats and loot appear once you have visited its area.</p>' + sec('Where to Find It', list(spots.map(a => `<button class="place" data-go="area:${a}"><span>${esc(areaName(a))}</span></button>`)));
  const b = G().bosses.find(b => b.units?.some(u => u.name === name) && spots.includes(b.area));
  return h(name, inPlace(b ? link('boss', b.id, BOSS_KIND[b.kind]) : 'Enemy', a, `Lives in ${spots.length} Places`)) + (foesKnown() ? '' : NO_FILES) + nature(near, true) + natureRest(near, sec)
    + forBazaar([...f.ways.values()].flatMap(m => [...m.keys()].filter(id => [...m.get(id)].some(x => a ? x === a : visited(x)))), true)
    + record(name) + sec('Where to Find It', (a ? '' : '<p class="dim">The numbers above are for all its places together. Click on a Place to see the exact ones there.</p>') + list(spots.map(x => `<button class="place" data-go="foe:${esc(name)}@${x}" ${x === a ? 'aria-current="true"' : ''}><span>${esc(areaName(x))}</span><em>Level ${levelOf(groups.filter(g => g.a === x).map(g => g.u))}</em></button>`)))
    + carries([...f.ways].flatMap(([k, m]) => [...m.keys()].filter(id => !a || m.get(id).has(a)).map(id => [k, id, [...f.odds.get(k + id) || []]])), 'foe:' + name, groups.some(g => g.kind === 'usual'));
}

const spotOf = b => { const names = new Set((b.units || []).map(u => u.first)); return G().areas[b.area].foes.flatMap(f => f.units).find(u => names.has(u.first) && u.spots?.length)?.spots[0] || null; };
function boss(id) {
  const b = G().bosses.find(x => x.id === id), { status: s, req: r } = fight(b), won = s === 'done', known = bossKnown(b), c = b.check && G().checkById[b.check];
  let out = h(bossName(b), inPlace(`${BOSS_KIND[b.kind]}, ${won ? 'Defeated' : s === 'locked' ? 'Not Possible Yet' : openWorld() ? 'You Can Fight It Now' : 'Not Defeated Yet'}`, b.area));
  // a reward that was collected proves the fight, so there is nothing to take back then
  out += `<p>${won && !S.P.beaten.includes(id) ? '' : btn('beat:' + id, won ? 'Defeated' : 'Mark as Defeated', won ? 'on' : '')} ${btn('fight:' + id, 'Show on Map')}</p>`;
  const way = won ? '' : howTo(b.area, spotOf(b));
  if (!known) return out + '<p class="dim">Its name and stats appear once you have been there.</p>' + way + (openWorld() ? sec('What You Need', needs(r) || '<p class="dim">Nothing. It is open from the start.</p>') : '');
  if (openWorld() && !won) out += sec('What You Need', needs(r) || '<p class="dim">Nothing. It is open from the start.</p>');
  if (!foesKnown()) out += NO_FILES;
  for (const u of b.units) { const one = [{ a: b.area, u }]; out += sec(b.units.length > 1 || u.name !== b.name ? u.name : 'Stats', nature(one, u === b.units.at(-1))) + natureRest(one, sec); } // several: the name stands above all that belongs to it
  const ways = b.units.flatMap(u => waysOf(b.area, u).map(([k, i, key, odds]) => [k + (key ? ':' + key : ''), i, odds ? [odds] : []]));
  out += carries(ways, 'foe:' + b.units[0].name);
  if (c) out += sec('Reward', c.hunt ? list([checkRow(c)]) : given(c));
  return out + way;
}

function dotPage(d) {
  const page = { crystal: crystalPage, strahl: strahlPage, road: roadPage, glint: glintPage }[d.kind];
  if (page) return page(d, { h, sec, list, btn, itemRow, secret, wayIn: lacks });
  if (d.kind === 'mark' && !visited(d.area) && !isDone(d.check)) {
    const b = toggle('mark:' + d.check.id, 'Show Which Hunt');
    if (markKnown(d)) return checkPage(d.check.id).replace('</p>', () => '</p>' + b); // right below the title, like when it was hidden
    return h('Hunt Mark', link('area', d.area, areaName(d.area))) + b + '<p class="dim">The target of a Hunt appears here. Its name shows once you have been here.</p>';
  }
  if (d.check) return checkPage(d.check.id);
  if (d.kind === 'foe') {
    if (!visited(d.area)) return h('Unknown Enemy', link('area', d.area, areaName(d.area))) + `<p class="dim">Its name and level appear once you have been here.</p><p>${btn('visit:' + d.area, 'I Have Been Here')}</p>`;
    return h('Enemies Here', link('area', d.area, areaName(d.area))) + list(d.units.map(u => `<button class="place" data-go="foe:${esc(u.name)}@${d.area}"><span>${esc(u.name)}</span><em>Level ${levelOf([u])}</em></button>`)) + (d.instead ? `<p class="dim">Rare. It sometimes appears instead of ${d.instead.map(esc).join(' or ')}.</p>` : '');
  }
  const g = (d.npc.rewards || []).map(r => G().checkById[r]).filter(c => c && !c.absent);
  if (d.npc.hints && hasHints()) return h(npcTitle(d.npc, d.area), link('area', d.area, areaName(d.area))) + `<p class="note">${waitingText(true) || 'This Moogle tells you every Hint you have earned. There is nothing new at the moment.'}</p><p>${btn('view:hints', 'Show My Hints')}</p>` + sec('Can Give You', list(g.map(checkRow)));
  return h(npcTitle(d.npc, d.area), link('area', d.area, areaName(d.area))) + (g.length ? sec('Can Give You', list(g.map(checkRow))) : '<p class="dim">Just someone to talk to.</p>');
}

let drawn = '', side = null; // side: what the page has for the small box next to it
export function render() {
  if (!S.P) return;
  const focus = document.activeElement?.dataset?.note, { kind, id } = current;
  if (focus) return; // do not rebuild while a note is being typed
  const page = { home, license: () => licensePage(id, { h, sec, owned, hint }), region: () => region(+id), area: () => area(id), check: () => checkPage(id), item: () => item(id), chest: () => chest(id.split(':')), shop: () => shop(+id), foe: () => foe(id), ware: () => warePage(+id, { h, btn, sec, list, itemRow, careful }), boss: () => boss(id), moment: () => momentPage(id), member: () => memberPage(+id, { h, sec, btn, link, needs, howTo }), dot: () => dotPage(id) }[kind];
  const now = pageKey(current), same = drawn === now, opened = same ? [...panel.querySelectorAll('details[open] > summary')].map(x => x.textContent) : []; // what is folded out stays so when the game changes something
  drawn = now; side = null;
  const body = page();
  panel.innerHTML = `<div class="top">${kind !== 'home' ? '<button class="back" data-go="home:">What to Do Now</button>' : '<span></span>'}${arrows()}</div>` + (current.glance ? '<p class="glance">Just found. The page from before comes back by itself; click here to keep this one.</p>' : '') + body;
  renderSide(side);
  for (const x of opened.length ? panel.querySelectorAll('summary') : []) if (opened.includes(x.textContent)) x.parentElement.open = true;
}
