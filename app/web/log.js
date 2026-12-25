// The Action Log: next to the list of loot (loot.js) everything else that happened, the enemies, the milestones and the numbers of this playthrough.
import { S, openWorld, bosses, visited, been, beaten, chestsOf, chestOpened, esc } from './store.js';
import { icon, square, DEEDS } from './icons.js';
import { showing } from './panel.js';
import { renderLoot } from './loot.js';
import { areaName, checkTitle, bossName, BOSS_KIND, dayOf, playTime, spent, inSave } from './words.js';
import { isOn } from './switches.js';
import { party } from './party.js';
import { order } from './members.js';

const VIEWS = [['loot', 'Loot'], ['all', 'Everything'], ['foes', 'Enemies'], ['miles', 'Milestones'], ['numbers', 'Numbers']];
const PEOPLE = ['Vaan', 'Ashe', 'Fran', 'Balthier', 'Basch', 'Penelo'];
const root = document.getElementById('loot-view'), [lootNav, nav] = root.querySelectorAll('.cats'), [lootSide, side] = root.querySelectorAll('.list-side'), head = side.querySelector('.list-head'), ul = side.querySelector('.list');
let view = 'loot', part = '', who = '', words = '', by = 'last', down = true, data = null, had = '';

const bar = `<div class="types views" role="tablist" aria-label="Action Log">${VIEWS.map(([k, n]) => `<button role="tab" data-log="${k}">${n}</button>`).join('')}</div>`;
lootSide.querySelector('.list-head').insertAdjacentHTML('afterbegin', bar);
head.innerHTML = `${bar}<div class="types who" role="group" aria-label="Whose Numbers"></div><input class="narrow" type="search" placeholder="Filter This List" aria-label="Filter This List" autocomplete="off"><p></p>
  <div class="line slain columns">${[['name', 'Enemy'], ['n', 'Defeated'], ['first', 'First'], ['last', 'Last']].map(([k, n]) => `<button data-by="${k}">${n}</button>`).join('')}</div>`;
const again = () => { renderLog(); ul.scrollTop = 0; };
export function showLog(v) { if (v !== view) { view = v; part = words = ''; head.querySelector('.narrow').value = ''; } again(); }
root.addEventListener('click', e => {
  const v = e.target.closest('[data-log]'), k = e.target.closest('[data-part]'), s = e.target.closest('.slain [data-by]'), p = e.target.closest('[data-who]');
  if (v) showLog(v.dataset.log);
  if (k) { part = k.dataset.part; again(); }
  if (p) { who = p.dataset.who; if (who && !NUMBERS.some(n => n[0] === part && n[2])) part = ''; again(); }
  if (s) { const x = s.dataset.by; down = by === x ? !down : x !== 'name'; by = x; again(); }
});
head.addEventListener('input', e => { if (e.target.matches('.narrow')) { words = e.target.value; again(); } });

// the long lists are only fetched while they are looked at
let asked = 0;
async function fetchLog() {
  const mine = `${S.run}:${S.rev}`, n = ++asked;
  try { const r = await fetch('/api/log'); if (!r.ok) throw 0; const d = await r.json(); if (n === asked) { data = d; had = mine; draw(); } } catch { if (!data) data = { log: [], casts: {}, totals: {}, stay: {}, when: {}, clock: 0 }; }
}
setInterval(() => { if (!root.hidden && view === 'numbers' && !document.hidden && S.live.state === 'on') fetchLog(); }, 2000);

// ---------------------------------------------------------------- words
const G = () => S.G, num = n => n.toLocaleString('en-US');
const clock = t => new Date(t * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const day = t => dayOf(t).replace(/^on /, ''), big = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const played = c => c > 0 && isOn('hours') ? `${playTime(c) || '0\u00a0min'} ${inSave() ? 'in the Save' : 'Played'}` : '';
export const whenText = (t, c) => `${t ? clock(t) : ''}${played(c) ? `<small>${played(c)}</small>` : ''}` || '\u2013';
const fullWhen = m => m ? `${big(day(m[0]))}, ${clock(m[0])}<small>${esc([played(m[1]), G().areas[m[2]] ? G().areas[m[2]].name || G().regions[G().areas[m[2]].home]?.name : ''].filter(Boolean).join(', '))}</small>` : '';

// ---------------------------------------------------------------- enemies: the game counts them by kind, and a few kinds have several names
let kinds = null, drawnFor = null;
function kindBook() {
  if (kinds && drawnFor === S.seed) return kinds;
  drawnFor = S.seed; kinds = new Map();
  const special = new Map(bosses().flatMap(b => (b.units || []).map(u => [u.name, b])));
  for (const [a, e] of Object.entries(G().areas)) for (const f of e.foes) for (const u of f.units) {
    const n = (S.seed.foes?.[a.slice(0, 5)]?.[u.u]?.n) ?? G().foes[a.slice(0, 5)][u.u]?.n;
    if (n == null) continue;
    if (!kinds.has(n)) kinds.set(n, new Map());
    const m = kinds.get(n); m.set(u.name, [...m.get(u.name) || [], a]);
  }
  kinds.special = special;
  return kinds;
}
export function foeOf(n) { // the names of the ones that live where the player has been: { name, go, boss }
  const m = kindBook().get(+n); if (!m) return { name: 'Unknown Enemy', go: '' };
  const all = [...m], seen = all.filter(([, l]) => l.some(visited)), l = seen.length ? seen : all.slice(0, 1), at = l[0][1].find(visited);
  return { name: l.map(x => x[0]).slice(0, 3).join(' or '), names: l.map(x => x[0]), go: at ? `foe:${l[0][0]}@${at}` : `foe:${l[0][0]}`, boss: l.map(x => kinds.special.get(x[0])).find(Boolean) };
}
export const defeats = name => { const n = [...kindBook()].find(([, m]) => m.has(name))?.[0], r = n != null && S.P.foes?.[n]; return r ? { n: r[0], first: r[1], last: r[2].at(-1), others: [...kindBook().get(n).keys()].filter(x => x !== name) } : null; };
export const lastDefeat = r => fullWhen(r);
const TYPE = [['', 'All'], ['usual', 'Enemies'], ['story', 'Bosses'], ['hunt', 'Hunts'], ['rare', 'Rare Game'], ['esper', 'Espers']], typeOf = b => !b ? 'usual' : b.kind === 'optional' ? 'story' : b.kind;
function slain() {
  const rows = Object.entries(S.P.foes || {}).map(([n, [k, first, lasts]]) => { const f = foeOf(n); return { ...f, n: k, first, last: lasts.at(-1), type: typeOf(f.boss) }; });
  const there = new Set(rows.map(r => r.boss?.id).filter(Boolean)), marks = new Map(data.log.filter(r => r[0] === 'boss').map(r => [r[1], r.slice(2)]));
  for (const b of bosses().filter(b => beaten(b) && !there.has(b.id))) { const w = data.when['b' + b.id], m = marks.get(b.id) || (w > 0 ? [0, w, b.area] : null); rows.push({ name: bossName(b), go: 'boss:' + b.id, n: 1, first: m, last: m, boss: b, type: typeOf(b) }); }
  return rows;
}

// ---------------------------------------------------------------- what happened: { kind, t, c: play time, title, more, place, go, pic }
const MILES = [['', 'All'], ['boss', 'Bosses and Hunts'], ['item', 'Key Items'], ['check', 'Rewards'], ['place', 'New Places'], ['party', 'Party'], ['over', 'Game Overs']];
const lostText = l => { const items = (l.items || []).map(([i, n]) => `${G().items[i]?.name || 'Something'}${n > 1 ? ` \u00d7${n}` : ''}`), more = [l.gil && `${num(l.gil)} gil`, l.beaten?.length && `${l.beaten.length} Boss${l.beaten.length > 1 ? 'es' : ''}`, l.checks?.length && `${l.checks.length} Reward${l.checks.length > 1 ? 's' : ''}`].filter(Boolean); return [...items, ...more].join(', '); };
function mile([kind, key, t, c, a, lost], first) {
  const row = { kind, t, c, place: G().areas[a] ? areaName(a) : '' };
  if (kind === 'boss') { const b = G().bosses.find(b => b.id === key); return b && { ...row, title: `${bossName(b)} Defeated`, more: BOSS_KIND[b.kind], go: 'boss:' + key, pic: '<i class="foe"></i>' }; }
  if (kind === 'check') { const x = G().checkById[key]; return x && { ...row, title: checkTitle(x), more: 'Reward Collected', go: 'check:' + key, pic: '<i class="star"></i>' }; }
  if (kind === 'item') { const i = G().items[key]; return i && { ...row, title: i.name, more: i.cat === 'Esper' ? 'Esper Won' : 'Key Item Found', go: 'item:' + key, pic: icon(i, 28) }; }
  if (kind === 'area') { const e = G().areas[key], r = G().regions[e?.home]; return e && { ...row, kind: 'place', zone: first, title: first && r ? r.name : e.name || 'Unnamed Place', more: first ? 'First Time Here' : 'New Area', go: 'area:' + key, pic: '<i class="pin"></i>' }; }
  if (kind === 'party') return { ...row, title: `${PEOPLE[key] || 'Somebody'} Joined`, more: 'New in the Party', go: order()?.includes(+key) && openWorld() ? 'member:' + order().indexOf(+key) : 'moment:' + t, pic: `<i class="face now" style="--c:${+key};--f:28px"></i>` };
  if (kind === 'win') return { ...row, title: 'You Have Beaten the Game', more: 'The End of This Playthrough', go: 'moment:' + t, pic: '<i class="star"></i>', cls: 'won' };
  if (kind === 'over' || kind === 'back') return { ...row, kind: 'over', go: 'moment:' + t, lost, title: kind === 'over' ? 'Game Over' : 'An Earlier Save Was Loaded', more: lost ? 'Lost: ' + lostText(lost) : kind === 'over' ? 'Nothing Was Lost' : '', pic: '<i class="over"></i>', cls: 'over' };
}
export const moment = t => { const r = data?.log.find(r => r[2] === +t && ['over', 'back', 'win', 'party'].includes(r[0])); return r && { ...mile(r), a: r[4], day: `${big(day(r[2]))}, ${clock(r[2])}` }; }; // for the page of a Game Over and the like, by its time
function miles() {
  const zones = new Set(), known = new Set(data.log.filter(r => r[0] === 'area').map(r => r[1]));
  for (const a of S.P.areas) if (!known.has(a)) zones.add(G().areas[a]?.home); // been there before the app kept this log
  const out = data.log.map(r => { const z = r[0] === 'area' && G().areas[r[1]]?.home, first = z != null && z !== false && !zones.has(z); if (first) zones.add(z); return mile(r, first); }).filter(Boolean);
  const named = new Set(data.log.map(r => (r[0] === 'boss' ? 'b' : '') + r[1])); // facts from before there was a log: only the play time is known
  for (const [f, w] of Object.entries(data.when)) if (w > 0 && !named.has(f) && (f[0] === 'b' || f[0] === '9' || '8C'.includes(f[0]))) { const m = mile(f[0] === 'b' ? ['boss', f.slice(1), 0, w] : f[0] === '9' ? ['check', f, 0, w] : ['item', f, 0, w]); if (m) out.push(m); }
  return out;
}
const NEWEST = (a, b) => (b.t || 0) - (a.t || 0) || b.c - a.c;
function loot() {
  return S.P.finds.filter(r => G().items[r[0]] && r[3] !== 's' && !(r[3] === '' && '8C'.includes(r[0][0]))).map(([id, n, t, how, at, c]) => ({ kind: how === 'b' ? 'bought' : 'loot', t, c, title: G().items[id].name + (n > 1 ? ` \u00d7${n}` : ''), more: how === 'b' ? 'Bought' : 'Found', place: how === 'b' ? G().shops[at]?.name || '' : G().areas[at] ? areaName(at) : '', go: 'item:' + id, pic: icon(G().items[id], 28) }));
}
const firsts = () => Object.entries(S.P.foes || {}).filter(([, r]) => r[1]).map(([n, r]) => { const f = foeOf(n); return { kind: 'foe', t: r[1][0], c: r[1][1], title: f.name, more: 'Defeated for the First Time', place: G().areas[r[1][2]] ? areaName(r[1][2]) : '', go: f.go, pic: '<i class="foe"></i>' }; });
const ALL = [['', 'Everything'], ['loot', 'Found'], ['bought', 'Bought'], ['foe', 'New Enemies'], ...MILES.slice(1)];

// ---------------------------------------------------------------- numbers
const GROUP = [['Buffs', /^(Regen|Haste|Float|Reflect|Protect|Shell|Bravery|Faith|Berserk|Decoy|Vanish|Bubble)(ga)?$/], ['Healing', /^(Cur|Rais|Aris|Renew|Esuna|Poisona|Blindna|Vox|Stona|Cleanse)/], ['Attack Magick', /^(Holy|Fir|Thund|Bliz|Aqua|Aero|Bio|Shock|Scourge|Flare|Ardor|Scathe|Dark|Gravi|Drain|Syphon)/], ['Hindering Magick', /./]];
export const groupOf = i => i.id[0] === '4' ? 'Technicks' : GROUP.find(g => g[1].test(i.name))[0];
function deed(id) { // one thing somebody can do: an item, magick or technick by its number, or X and the number of the action for the rest
  const i = G().items[id], x = G().acts?.[id], n = { id, n: 0, who: {} };
  if (id === 'KO') return { ...n, kind: 'ko' };
  if (i) { const what = id[0] === '3' ? 'magick' : id[0] === '4' ? 'technick' : 'item'; return { ...n, kind: what, name: i.name, group: what === 'item' ? DEEDS.item : groupOf(i), pic: icon(i, 26), go: 'item:' + id }; }
  if (!x) return null;
  const [name, what, more] = x, esper = what === 'summon' && G().items[more];
  return { ...n, kind: what, name, group: DEEDS[what], pic: esper ? icon(esper, 26) : square(DEEDS[what]), go: esper ? 'item:' + more : '', note: what === 'esper' ? more : '' };
}
function deeds() { // what the app has seen everybody do -> [{ id, kind, group, name, n, who: { character: n }, pic, go }]
  const m = new Map();
  for (const [k, n] of Object.entries(data.casts)) { const at = k.indexOf(':'), c = k.slice(0, at), id = k.slice(at + 1), r = m.get(id) || deed(id); if (!r) continue; r.n += n; r.who[c] = n; m.set(id, r); }
  return [...m.values()].sort((a, b) => b.n - a.n);
}
const tile = (n, text, tip = '') => `<div class="tile" ${tip ? `title="${esc(tip)}"` : ''}><b>${typeof n === 'number' ? num(n) : n}</b><span>${text}</span></div>`;
const word = (name, text) => `<div class="tile"><b class="word" title="${esc(name)}">${esc(name)}</b><span>${text}</span></div>`;
const bars = (rows, most = Math.max(...rows.map(r => r.n), 1)) => rows.map(r => `<li><${r.go ? `button data-go="${esc(r.go)}"` : typeof r.who === 'string' ? `button data-who="${r.who}"` : 'div'} class="line bar-row"><span class="pic">${r.pic || ''}</span><span class="nm">${esc(r.name)}${r.sub ? `<small>${r.sub}</small>` : ''}</span><span class="track"><i style="width:${r.n ? Math.max(2, r.n / most * 100) : 0}%"></i></span><b>${r.text ?? num(r.n)}</b></${r.go || typeof r.who === 'string' ? 'button' : 'div'}></li>`).join('');
const NUMBERS = [['', 'All', 1], ['acts', 'What Was Done', 1], ['magick', 'Magick', 1], ['used', 'Items Used', 1], ['people', 'Characters'], ['foes', 'Enemies'], ['places', 'Places']]; // 1: also for one character alone
const face = c => `<i class="face now" style="--c:${c};--f:26px"></i>`, OTHERS = { '*': 'Everybody Together', '-': 'Unknown Character' };
function numbers() {
  const t = data.totals, all = deeds(), z = [], sum = (l, f = r => r.n) => l.reduce((n, r) => n + f(r), 0), show = k => !part || part === k, zone = (name, body, note = '') => { if (body) z.push(`<li class="zone"><h3>${name}<span>${note}</span></h3></li>${body}`); };
  const crew = PEOPLE.map((name, c) => ({ name, c: String(c) })).filter(p => party().some(x => x.c === +p.c) || all.some(r => r.who[p.c])); // nobody who has not joined yet
  if (who && !crew.some(p => p.c === who)) who = '';
  const me = PEOPLE[who], mine = who ? all.filter(r => r.who[who]).map(r => ({ ...r, n: r.who[who], of: r.n })).sort((a, b) => b.n - a.n) : all, did = mine.filter(r => r.kind !== 'ko');
  const of = (...k) => did.filter(r => k.includes(r.kind)), count = (...k) => sum(mine.filter(r => k.includes(r.kind))), watched = 'While the App Was Open';
  const pick = head.querySelector('.who'), html = [{ c: '', name: 'Everybody' }, ...crew].map(p => `<button data-who="${p.c}" aria-pressed="${p.c === who}">${p.c ? face(p.c) : ''}${p.name}</button>`).join('');
  if (pick.dataset.html !== html) { pick.dataset.html = html; pick.innerHTML = html; }
  const names = r => r.who['-'] === r.n ? '' : Object.entries(r.who).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${esc(PEOPLE[c] || OTHERS[c] || 'Guest')} ${num(n)}`).join(', ');
  const share = r => r.of > r.n ? `${Math.round(r.n / r.of * 100)}% of All ${num(r.of)} in the Party` : '';
  const list = (l, most = part ? 200 : 8) => l.length && bars(l.slice(0, most).map(r => ({ ...r, sub: [r.note && esc(r.note), who ? share(r) : names(r)].filter(Boolean).join(': ') })));
  const favorite = (kinds, text) => { const r = of(...kinds)[0]; return r && word(r.name, `${text}, ${r.n === 1 ? 'once' : `${num(r.n)} Times`}`); };
  const byGroup = l => { const m = new Map(); for (const r of l) { const g = m.get(r.group) || { name: r.group, n: 0, of: 0 }; g.n += r.n; g.of += r.of || r.n; m.set(r.group, g); } return [...m.values()].sort((a, b) => b.n - a.n).map(g => ({ ...g, pic: square(g.name), sub: who ? share(g) : '' })); };
  const unseen = who ? 0 : ['attacks', 'magicks', 'technicks'].map((k, i) => [Math.max(0, (t[k] || 0) - count(['attack', 'magick', 'technick'][i])), k]).filter(x => x[0]);
  const before = unseen && unseen.length ? `Not Seen by the App: ${unseen.map(([n, k]) => `${num(n)} ${big(n === 1 ? k.slice(0, -1) : k)}`).join(', ')}` : watched;
  if (!part && who) {
    const my = sum(did), whole = sum(all.filter(r => r.kind !== 'ko'), r => PEOPLE.reduce((n, _, c) => n + (r.who[c] || 0), 0));
    zone(me, `<li class="tiles">${[tile(count('attack'), 'Attacks'), tile(count('magick'), 'Magicks Cast'), tile(count('technick'), 'Technicks Used'), tile(count('mist'), 'Quickenings', 'Each Link of a Mist Chain Counts'), tile(count('summon'), 'Espers Called'), tile(count('item'), 'Items Used'), tile(count('ko'), 'Times Knocked Out'),
      my && tile(`${Math.round(my / whole * 100)}<small>%</small>`, 'of the Whole Party'), favorite(['magick'], 'Favorite Magick'), favorite(['technick'], 'Favorite Technick'), favorite(['mist'], 'Favorite Quickening'), favorite(['item'], 'Favorite Item')].filter(Boolean).join('')}</li>`, watched);
  } else if (!part) {
    const rooms = Object.values(G().areas).filter(a => a.region != null && !a.as), overs = data.log.filter(r => r[0] === 'over').length;
    let once = 0, open = 0; for (const a of Object.keys(G().areas)) for (const c of chestsOf(a)) if (c.flag !== 255) { once++; if (chestOpened(a, c)) open++; }
    zone('At a Glance', `<li class="tiles">${[isOn('hours') && tile(playTime(spent()) || '0\u00a0min', 'Played', inSave() ? `All the Time You Really Played. Your Save Says ${inSave()}` : ''), tile(overs, 'Game Overs', 'Since the App Started This Log'), t.foes != null && tile(t.foes, 'Enemies Defeated'), tile(bosses().filter(beaten).length, 'Bosses and Hunts'), t.attacks != null && tile(t.attacks, 'Attacks'), t.magicks != null && tile(t.magicks, 'Magicks Cast'), t.technicks != null && tile(t.technicks, 'Technicks Used'), t.steals != null && tile(t.steals, 'Successful Steals'),
      tile(count('mist'), 'Quickenings', 'Each link of a Mist chain counts. Seen while the app was open'), tile(count('summon'), 'Espers Called', 'Seen While the App Was Open'), tile(count('ko'), 'Times Knocked Out', 'Seen While the App Was Open'),
      t.earned != null && tile(t.earned, 'Gil Earned'), t.spent != null && tile(t.spent, 'Gil Spent'), t.lp != null && tile(t.lp, 'License Points Earned'), t.clan != null && tile(t.clan, 'Clan Points'), tile(`${open}<small>/${once}</small>`, 'Treasures Opened', 'Treasures That Can Only Be Opened Once'), tile(`${rooms.filter(a => been(a.id)).length}<small>/${rooms.length}</small>`, 'Areas Visited'), tile(count('item'), 'Items Used')].filter(Boolean).join('')}</li>`, 'Since the Start of This Playthrough');
  }
  if (show('people') && !who) zone('Who Does What', crew.length && bars(crew.map(p => { const l = all.filter(r => r.kind !== 'ko' && r.who[p.c]).sort((a, b) => b.who[p.c] - a.who[p.c]), n = k => sum(l.filter(r => r.kind === k), r => r.who[p.c]), best = l.find(r => r.kind !== 'attack' && r.kind !== 'item');
    return { name: p.name, n: sum(l, r => r.who[p.c]), who: p.c, pic: face(p.c), sub: [n('attack') && `${num(n('attack'))} Attack${n('attack') > 1 ? 's' : ''}`, n('magick') && `${num(n('magick'))} Magick${n('magick') > 1 ? 's' : ''}`, n('technick') && `${num(n('technick'))} Technick${n('technick') > 1 ? 's' : ''}`, best && `Favorite: ${esc(best.name)}`].filter(Boolean).join(', ') || 'Nothing Seen Yet' }; }).sort((a, b) => b.n - a.n)), 'Click One for All the Details');
  if (show('acts')) {
    zone(who ? `What ${me} Does` : 'What Your Party Does', did.length ? bars(byGroup(did)) : `<li class="empty">Nothing seen yet. It fills up by itself as soon as ${who ? me : 'somebody'} attacks or casts something while the app is open.</li>`, before);
    zone('Attacks, Mist and Espers', list(of('attack', 'mist', 'chain', 'summon', 'esper')));
  }
  if (part === 'magick') zone('What Kind of Magick', byGroup(of('magick', 'technick')).length && bars(byGroup(of('magick', 'technick'))));
  if (show('magick')) zone('Magicks and Technicks', list(of('magick', 'technick')) || part && `<li class="empty">Nothing cast yet ${watched}.</li>`);
  if (show('used')) zone('Items Used', list(of('item')) || part && `<li class="empty">Nothing used yet ${watched}.</li>`);
  if (show('foes') && !who) zone('Defeated the Most', bars(slain().filter(r => r.type === 'usual').sort((a, b) => b.n - a.n).slice(0, part ? 100 : 8).map(r => ({ name: r.name, n: r.n, go: r.go, pic: '<i class="foe"></i>' }))));
  if (show('places') && !who && isOn('hours')) {
    const m = new Map(); for (const [a, n] of Object.entries(data.stay)) { const r = G().areas[a]?.home, k = part ? a : r ?? a; m.set(k, (m.get(k) || 0) + n); }
    const rows = [...m].filter(x => x[1] >= 60).sort((a, b) => b[1] - a[1]).slice(0, part ? 100 : 8).map(([k, n]) => ({ name: typeof k === 'number' ? G().regions[k].name : areaName(k), n, text: playTime(n), go: typeof k === 'number' ? 'region:' + k : 'area:' + k, pic: '<i class="pin"></i>' }));
    zone('Where You Spend Your Time', rows.length && bars(rows), watched);
  }
  ul.innerHTML = z.join('') || '<li class="empty">Nothing counted yet. It begins as soon as you play while the app is open.</li>';
  return NUMBERS.filter(n => !who || n[2]).map(([k, n]) => [k, n, '']);
}

// ---------------------------------------------------------------- drawing
export function renderLog() {
  if (!S.P) return;
  const own = view === 'loot';
  lootNav.hidden = lootSide.hidden = !own; nav.hidden = side.hidden = own;
  root.querySelectorAll('[data-log]').forEach(b => b.setAttribute('aria-selected', b.dataset.log === view));
  if (own) return renderLoot();
  if (data && had === `${S.run}:${S.rev}`) draw(); else fetchLog();
}
function draw() {
  if (view === 'loot' || root.hidden) return;
  const w = words.toLowerCase().split(/\s+/).filter(Boolean), fits = (...l) => { const s = l.join('\n').toLowerCase(); return w.every(x => s.includes(x)); }, sel = (({ kind, id }) => `${kind}:${id}`)(showing());
  head.querySelector('.narrow').hidden = view === 'numbers'; head.querySelector('.who').hidden = view !== 'numbers'; head.querySelector('.slain').hidden = view !== 'foes';
  let links, count = '';
  if (view === 'numbers') links = numbers();
  else if (view === 'foes') {
    const all = slain(), at = l => l?.[0] || (l ? l[1] / 1e9 : 0), val = r => by === 'name' ? r.name : by === 'n' ? r.n : at(r[by]);
    links = TYPE.map(([k, n]) => [k, n, all.filter(r => !k || r.type === k).length]).filter(l => !l[0] || l[2]);
    const rows = all.filter(r => (!part || r.type === part) && fits(r.name, BOSS_KIND[r.boss?.kind] || '')).sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (down ? -1 : 1) || a.name.localeCompare(b.name); });
    const cell = (m, r) => m ? m[0] ? fullWhen(m) : played(m[1]) || 'Before the App Was Tracking' : '<small>Before the App Was Tracking</small>';
    head.querySelectorAll('[data-by]').forEach(b => { b.dataset.dir = b.dataset.by === by ? down ? 'down' : 'up' : ''; });
    ul.innerHTML = rows.map(r => `<li><button class="line slain" data-go="${esc(r.go)}" ${r.go === sel ? 'aria-current="true"' : ''}><span class="nm">${esc(r.name)}${r.boss ? `<small>${BOSS_KIND[r.boss.kind]}</small>` : ''}</span><b>${r.n >= 254 ? '254+' : r.n}</b><span class="at">${cell(r.first, r)}</span><span class="at">${cell(r.last, r)}</span></button></li>`).join('') || `<li class="empty">${words ? 'Nothing matches that filter.' : 'No enemies defeated yet.'}</li>`;
    count = `${num(rows.reduce((s, r) => s + r.n, 0))} Defeated`;
  } else {
    const all = (view === 'miles' ? miles() : [...loot(), ...firsts(), ...miles()]).sort(NEWEST), quiet = r => part === 'place' || r.kind !== 'place' || r.zone; // every single area only where they are asked for
    links = (view === 'miles' ? MILES : ALL).map(([k, n]) => [k, n, all.filter(r => (!k ? quiet(r) : r.kind === k)).length]).filter(l => !l[0] || l[2] || l[0] === 'over');
    const rows = all.filter(r => (part ? r.kind === part : quiet(r)) && fits(r.title, r.more, r.place));
    let last = null;
    ul.innerHTML = rows.slice(0, 400).map(r => { const d = r.t ? big(day(r.t)) : 'Before the App Saved Dates', next = d !== last; last = d;
      return (next ? `<li class="zone"><h3>${d}</h3></li>` : '') + `<li><${r.go ? `button data-go="${esc(r.go)}"` : 'div'} class="line event ${r.cls || ''}" ${r.go && r.go === sel ? 'aria-current="true"' : ''}><span class="pic">${r.pic}</span><span class="nm">${esc(r.title)}<small>${esc(r.more)}</small></span><span class="ps">${esc(r.place)}</span><em>${whenText(r.t, r.c)}</em></${r.go ? 'button' : 'div'}></li>`; }).join('') + (rows.length > 400 ? `<li class="empty dim">${rows.length - 400} older ones. Pick a kind on the left or use the filter to find them.</li>` : '')
      || `<li class="empty">${words ? 'Nothing matches that filter.' : part === 'over' ? 'No Game Over so far.' : 'Nothing here yet. What happens in the game appears here by itself.'}</li>`;
    count = `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`;
  }
  head.querySelector('p').textContent = count;
  nav.innerHTML = links.map(([k, n, c]) => `<button data-part="${k}" ${k === part ? 'aria-current="true"' : ''}><span>${n}</span><b>${c}</b></button>`).join('');
}
