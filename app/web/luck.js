// Luck: the game's random numbers in plain words. The game goes through one long line of dice that are thrown already; everything that
// happens takes the next ones. So what a treasure or a steal would give right now is certain, and also in how many steps something better comes.
import { S, chestsOf, chestsKnown, chestOpened, isRevealed, chestKey, hoardShown, waysOf, openWorld, had, esc } from './store.js';
import { icon, square, DEEDS } from './icons.js';
import { areaName, dayOf } from './words.js';
import { showLoot } from './enemies.js';
import { lootNow, steals } from './chances.js';
import { tick } from './switches.js';

const VIEWS = [['here', 'Treasures Here'], ['steal', 'Stealing'], ['acts', 'What Uses Steps'], ['proof', 'Was It Right?'], ['dice', 'The Numbers']];
const root = document.getElementById('luck-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), ul = root.querySelector('.list');
let view = 'here', d = null, was = '', acc = 0, quiet = 0, lastUse = 0, steps = null, pace = [];
const AHEAD = 40;

nav.innerHTML = VIEWS.map(([k, n]) => `<button data-luck="${k}"><span>${n}</span></button>`).join('');
root.addEventListener('click', e => { const v = e.target.closest('[data-luck]'); if (v) { view = v.dataset.luck; was = ''; draw(); ul.scrollTop = 0; } });

// ---------------------------------------------------------------- the same rules as in the game (see watch.py, which checks them)
export function treasure(c, rolls, k, armlet) { // -> { kind, id | gil }
  if (rolls[k] % 100 < c.gilChance) { const most = c.gil[armlet ? 1 : 0], n = most && (c.vary ?? 1) ? rolls[k + 1] % most + 1 : most; return n ? { kind: 'gil', gil: n } : { kind: 'nothing' }; }
  const n = rolls[k + 1] % 100 < (armlet ? 95 : 50) ? 0 : 1, id = c[armlet ? 'rare' : 'items'][n];
  return id === 'FFFF' ? { kind: 'nothing' } : { kind: 'item', id, n };
}
export function steal(rolls, k, cuffs) { // -> 3 rare, 2 uncommon, 1 common; with Thief's Cuffs several at once
  const r = [0, 1, 2].map(i => rolls[k + i] % 100);
  if (cuffs) return [r[0] < 6 && 3, r[1] < 30 && 2, r[2] < 80 && 1].filter(Boolean);
  return r[0] < 3 ? [3] : r[1] < 10 ? [2] : r[2] < 55 ? [1] : [];
}
const GRADE = ['Nothing', 'Common', 'Uncommon', 'Rare'];

// ---------------------------------------------------------------- reading, only while the page is open
let busy = false;
async function read() {
  if (root.hidden || document.hidden || busy || !S.P) return;
  busy = true;
  try { const r = await fetch('/api/luck'); if (r.ok) d = await r.json(); } catch { d = d && { ...d, on: false }; }
  busy = false;
  const now = Date.now();
  if (d?.on) {
    const n = steps == null || d.steps < steps ? 0 : d.steps - steps; steps = d.steps;
    if (n) { acc += n; quiet = now; }
    if (acc && now - quiet > 1200) { lastUse = acc; acc = 0; }
    pace = [...pace.filter(x => now - x[0] < 6000), [now, n]];
  }
  draw();
}
setInterval(read, 250);
export function renderLuck() { was = ''; draw(); read(); }

// ---------------------------------------------------------------- how to get there: with what always takes the same number of steps
const nameOf = k => k === 'attack' ? 'Attack' : S.G.items[k]?.name || S.G.acts?.[k]?.[0] || 'Something';
const times = (n, k) => k === 'attack' ? `${n} Attack${n > 1 ? 's' : ''}` : `${n} \u00d7 ${nameOf(k)}`;
const steady = () => Object.entries(d.moves).filter(([, l]) => l.length > 1 && l[0] > 0 && l.every(x => x === l[0])).map(([k, l]) => [k, l[0]]);
function wayTo(n) {
  if (!n) return '';
  const l = steady(); let best = null;
  for (const [a, x] of l) for (let i = 1; i * x <= n && i <= 12; i++) {
    const rest = n - i * x;
    if (!rest) { if (!best || i < best.n) best = { n: i, text: times(i, a) }; continue; }
    for (const [b, y] of l) if (b !== a && rest % y === 0 && rest / y + i <= 12 && (!best || rest / y + i < best.n)) best = { n: rest / y + i, text: `${times(i, a)} and ${times(rest / y, b)}` };
  }
  return best ? best.text : '';
}
const reach = () => [...new Set(steady().flatMap(([, x], i, l) => l.flatMap(([, y]) => [0, 1, 2, 3, 4].flatMap(p => [0, 1, 2, 3, 4].filter(q => p + q > 0 && p + q <= 4).map(q => p * x + q * y)))))].filter(n => n < d.rolls.length - 3); // the steps up to four of these actions lead to
const when = n => n === 0 ? '<b class="now">Now</b>' : n < 0 ? '<b class="late">Not Soon</b>' : `<b>${n}<small>Step${n > 1 ? 's' : ''}</small></b>`;
const nextOf = f => { for (let k = 0; k < d.rolls.length - 3; k++) if (f(k)) return k; return -1; };

// ---------------------------------------------------------------- the views
const strip = rows => `<li class="strip" style="--n:${AHEAD}"><div class="scale"><span></span>${Array.from({ length: AHEAD }, (_, k) => `<i>${k === 0 ? 'Now' : k % 5 ? '' : k}</i>`).join('')}</div>${rows.map(([name, f]) => `<div><span>${name}</span>${Array.from({ length: AHEAD }, (_, k) => { const [g, say] = f(k); return `<i class="g${g}" title="${esc(`${k ? `In ${k} Step${k > 1 ? 's' : ''}` : 'Now'}: ${say}`)}"></i>`; }).join('')}</div>`).join('')}</li>`;
const legend = l => `<li class="keys">${l.map(([g, n]) => `<span><i class="g${g}"></i>${n}</span>`).join('')}</li>`;
const zone = (name, note = '') => `<li class="zone"><h3>${name}<span>${note}</span></h3></li>`;
const card = (pic, name, sub, rows, cls = '') => `<li class="fate ${cls}">${pic}<div class="nm">${name}<small>${sub}</small></div><div class="fates">${rows.join('')}</div></li>`;
const fate = (pic, name, n, extra = '') => `<div class="one${n === 0 ? ' now' : ''}">${pic}<span>${name}${extra || wayTo(n) ? `<small>${esc(extra || `For Example ${wayTo(n)}`)}</small>` : ''}</span>${when(n)}</div>`;

// ---------------------------------------------------------------- the treasures of the area, always all of them: also those that were opened before
const nf = n => n.toLocaleString('en-US'), box = (title, text) => `<li class="note"><p><b>${title}</b></p><p>${text}</p></li>`;
function hoard() { // -> [{ c, i, name, here: does it stand there now, opened, told: may its content be named, most: gil, sure: the only item, luck: does anything depend on the numbers }]
  const a = d.area, [now] = d.there || [], arm = d.armlets.length > 0;
  return (a && S.G.areas[a] && chestsKnown() ? chestsOf(a) : []).map((c, i) => {
    const n = c.n ?? S.G.areas[a].chests.find(x => x.off === c.off)?.n, opened = chestOpened(a, c), shown = hoardShown(a) || isRevealed('chest:' + chestKey(a, c));
    const most = (c.vary ?? 1) ? c.gil[arm ? 1 : 0] : 0, ids = c[arm ? 'rare' : 'items'], sure = ids[0] === ids[1];
    return { c, i, arm, shown, opened, ids, most, sure, name: `Treasure ${i + 1}`, told: shown || opened, here: !d.there || n == null || !!(now >> n & 1), luck: (c.gilChance > 0 && most > 1) || (c.gilChance < 100 && !sure) || (c.gilChance > 0 && c.gilChance < 100) };
  });
}
const what = (t, r) => r.kind === 'gil' ? `${nf(r.gil)} gil` : r.kind === 'nothing' ? 'Nothing' : t.told ? S.G.items[r.id]?.name || 'Something' : t.sure ? 'An Item' : r.n ? 'The Second Item' : 'The First Item';
const grade = (t, r) => r.kind === 'gil' ? r.gil >= t.most * .9 ? 3 : r.gil >= t.most / 2 ? 2 : 1 : r.kind === 'nothing' ? 0 : r.n ? 3 : 2;
const plain = (pic, name, sub, cls = '') => `<div class="one ${cls}">${pic}<span>${name}${sub ? `<small>${sub}</small>` : ''}</span></div>`;
const purse = '<i class="coin"></i>', hidden = n => `<i class="secret small">${n}</i>`;
function insides(t) { // the boxes of one treasure
  const { c, arm } = t, rows = [], at = k => treasure(c, d.rolls, k, arm), other = c[arm ? 'items' : 'rare'], gil = k => { const r = at(k); return r.kind === 'gil' ? r.gil : 0; };
  if (c.gilChance > 0) {
    if (t.most > 1) {
      const best = l => l.reduce((x, k) => gil(k) > gil(x) ? k : x, l[0]), top = best(Array.from({ length: AHEAD }, (_, k) => k)), near = wayTo(top) ? null : best([0, ...reach()]);
      if (gil(top)) rows.push(fate(purse, `${nf(gil(top))} gil`, top, wayTo(top) ? `The most in the next ${AHEAD} steps, for example ${wayTo(top)}` : `The Most in the Next ${AHEAD} Steps`));
      if (near && gil(near) > gil(0)) rows.push(fate(purse, `${nf(gil(near))} gil`, near, `The Most with Up to Four Actions: ${wayTo(near)}`));
    } else rows.push(plain(purse, `${nf(c.gil[arm ? 1 : 0])} gil`, c.gilChance >= 100 ? 'Always the Same' : ''));
  }
  if (c.gilChance < 100) {
    if (t.sure && t.ids[0] === 'FFFF') rows.push(plain('', 'Nothing', c.gilChance > 0 ? 'If It Is Not gil' : ''));
    else if (t.sure && !c.gilChance) rows.push(plain(t.told ? icon(S.G.items[t.ids[0]] || {}, 24) : hidden('?'), t.told ? esc(S.G.items[t.ids[0]]?.name || 'Something') : 'An Item', t.told ? 'Always, Whatever the Numbers Say' : 'Always the Same One. Hidden Until You Open It'));
    else t.ids.forEach((id, k) => { if (id !== 'FFFF' && !(k && t.sure)) rows.push(fate(t.told ? icon(S.G.items[id] || {}, 24) : hidden(k + 1), t.told ? esc(S.G.items[id]?.name || 'Something') : t.sure ? 'An Item' : k ? 'The Second Item' : 'The First Item', nextOf(j => { const r = at(j); return r.kind === 'item' && r.id === id; }))); });
    if (!arm) for (const id of new Set(other)) if (id !== 'FFFF' && !t.ids.includes(id)) {
      const pic = t.shown ? icon(S.G.items[id] || {}, 24) : hidden('?'), name = t.shown ? esc(S.G.items[id]?.name || 'Something') : 'Another Item';
      rows.push(other[0] === other[1] && !c.gilChance ? plain(pic, name, 'Always, If Somebody Wears It', 'Arm Off') : fate(pic, name, nextOf(j => { const r = treasure(c, d.rolls, j, true); return r.kind === 'item' && r.id === id; })).replace('class="one', 'class="one arm off'));
    }
  }
  return rows;
}
function here() {
  if (!chestsKnown()) return '<li class="empty">The app needs the files your randomizer made to know the treasures; see Options.</li>';
  const all = hoard(), arm = d.armlets.length > 0, open = all.filter(t => t.here), away = all.filter(t => !t.here), lucky = [...open, ...away].filter(t => t.luck);
  const mod = d.always ? box('You have a mod that makes every treasure appear', 'The ones you opened come back as well, as soon as you leave this place and return, so you can take them again and again. All of them are listed here with what they would give you.') : '';
  if (!all.length) return mod + '<li class="empty">There are no treasures in this area.</li>';
  const back = t => t.opened ? d.always ? 'Opened, it is back when you return' : t.c.flag === 255 && !openWorld() ? 'Opened, it can come back' : 'Opened, it does not come back' : `Appears ${t.c.spawn}% of the time`;
  const one = t => { const r = treasure(t.c, d.rolls, 0, t.arm), g = t.luck ? grade(t, r) : 0, more = !t.arm && t.c.gilChance > 0 && t.c.gil[1] > t.most && t.most ? `, with the Diamond Armlet up to ${nf(t.c.gil[1])}` : '';
    const sub = [!t.here ? back(t) : t.opened ? 'Opened Before' : '', t.luck ? `${t.here ? 'Now' : 'It Would Give'}: ${esc(what(t, r))}` : '', t.most && t.c.gilChance > 0 ? `Up to ${nf(t.most)} gil${more}` : ''].filter(Boolean).join('<br>');
    return card('<i class="chestpic"></i>', t.name, sub, insides(t), `${g === 3 ? 'good' : ''}${t.here ? '' : ' away'}`); };
  return mod + (open.length ? zone('Standing Here Now', arm ? 'with the Diamond Armlet On' : 'Without the Diamond Armlet') + open.map(one).join('') : '')
    + (away.length ? zone('Not Here Right Now') + (d.always ? '' : '<li class="note-row">Which treasures stand here is decided when you come in, and the game remembers it for the last three places. For a new try, walk through three other places first.</li>') + away.map(one).join('') : '')
    + (lucky.length ? zone('The Next Steps, One Box Each') + strip(lucky.map(t => [t.name, k => { const r = treasure(t.c, d.rolls, k, t.arm); return [grade(t, r), what(t, r)]; }])) + legend([[0, 'Nothing'], [1, 'Less than Half of the gil'], [2, 'Half of the gil or more, or the first item'], [3, 'Almost All of the gil, or the Second Item']]) : zone('The Next Steps') + '<li class="note-row">Nothing here depends on luck: these treasures always give the same.</li>')
    + `<li class="note-row dim">${arm ? 'Somebody wears the Diamond Armlet right now.' : 'Nobody wears the Diamond Armlet right now. The small word \u201cArmlet\u201d marks what needs it.'}${all.some(t => !t.told && t.c.gilChance < 100) ? ' Items stay hidden until you open the treasure. Options, Show and hide can show them.' : ''}</li>`;
}
function stealing() {
  const mod = lootNow().stealAll, all = l => [3, 2, 1].map(g => fate(`<i class="g${g} dot"></i>`, GRADE[g], nextOf(k => steal(d.rolls, k, l).includes(g)))), say = l => l.map(g => GRADE[g].toLowerCase()).join(' and ') || 'nothing';
  const big = s => s[0].toUpperCase() + s.slice(1), good = l => steal(d.rolls, 0, l).includes(3) ? 'good' : '';
  return (mod ? box('You have a mod that gives you all the items when Stealing', 'Every steal succeeds and gives everything in the squares below, so you never have to wait for a good step.')
    : lootNow().blocked ? box('You have a mod that has its own rules for stealing', 'It is The Insurgent\u2019s Forge. Because of it, the mod that gives you everything when Stealing does nothing, and the usual chances count.') : '')
    + (had('400B') ? '' : box('You do not have the Technick Steal yet', 'Until then this page only shows what a steal would give.'))
    + `<li class="note-row">${tick('foeloot')}</li>` + victims(mod)
    + zone(mod ? 'Without That Mod' : 'If You Steal Now', mod ? 'How the Steps Would Decide' : 'the Same for Every Enemy')
    + card('', 'Without Thief\u2019s Cuffs', `Now: ${say(steal(d.rolls, 0, false))}`, all(false), good(false)) + card('', 'With Thief\u2019s Cuffs', `Now: ${say(steal(d.rolls, 0, true))}`, all(true), good(true))
    + zone('The Next Steps, One Box Each') + strip([['Without', k => { const l = steal(d.rolls, k, false); return [l[0] || 0, big(say(l))]; }], ['With Cuffs', k => { const l = steal(d.rolls, k, true); return [l[0] || 0, big(say(l))]; }]]) + legend(GRADE.map((n, g) => [g, n]))
    + '<li class="note-row dim">The steps are the same for every enemy. But if a step says rare and the enemy has no rare item, you get nothing. The steal counts at the moment the character reaches the enemy: if something else happens in between, a hit for example, that step is already used.</li>';
}
// ---------------------------------------------------------------- what the enemies have: three squares each, common, uncommon and rare
function victims(mod) {
  const units = (S.G.areas[d.area]?.foes || []).flatMap(f => f.units), near = new Map(), rest = new Map();
  for (const f of d.foes || []) { // around the party right now, as the game itself says; the one that is targeted comes first
    const name = units.find(u => u.u === f.u)?.name; if (!name) continue;
    const k = JSON.stringify([name, f.steals, f.done]), e = near.get(k);
    if (e) e.n++; else near.set(k, { name, ids: f.steals, done: f.done, target: f.target, n: 1 });
  }
  const seen = new Set([...near.values()].map(e => e.name));
  for (const u of units) if (!seen.has(u.name) && !rest.has(u.name)) { const l = waysOf(d.area, u); rest.set(u.name, { name: u.name, ids: [0, 1, 2].map(n => l.find(w => w[0] === 'steal' + n)?.[1] || null) }); }
  const all = [...near.values()], one = all.filter(e => e.target), more = all.filter(e => !e.target), other = [...rest.values()].filter(e => e.ids.some(Boolean)), draw = l => l.map(e => victim(e, mod)).join('');
  return (one.length ? zone('The Enemy You Target') + draw(one) : '') + (more.length ? zone('Around You', 'the Closest First') + draw(more) : '')
    + (d.foes && !all.length ? zone('Around You') + '<li class="empty">No enemy is around. As soon as there is one, it shows up here by itself, and the one you target comes first.</li>' : '')
    + (other.length ? zone(d.foes ? 'Also in This Area' : 'In This Area') + draw(other) : '');
}
function victim({ name, ids, n = 1, done }, mod) {
  const key = 'foe:' + name, told = showLoot() || isRevealed(key), any = ids.some(Boolean), got = steal(d.rolls, 0, false)[0];
  const now = mod ? '' : got ? told ? ids[got - 1] ? S.G.items[ids[got - 1]]?.name : `nothing, it has no ${GRADE[got].toLowerCase()} item` : GRADE[got].toLowerCase() : 'nothing';
  const sub = [n > 1 ? `${n} of Them Here` : '', !any ? 'It has nothing to steal' : done ? 'Something was stolen from it already, so it has nothing more' : now && `A Steal Right Now: ${esc(now)}`].filter(Boolean).join('<br>');
  const show = any && !showLoot() ? `<button class="btn" data-act="${told ? 'hide' : 'reveal'}:${esc(key)}">${told ? 'Hide' : 'Show'} What It Carries</button>` : '';
  return `<li class="victim ${done ? 'done' : ''}"><div class="nm"><button data-go="foe:${esc(name)}@${d.area}">${esc(name)}</button>${sub ? `<small>${sub}</small>` : ''}</div>${show}${any ? `<div class="takes">${ids.map((id, k) => take(id, k, told, mod, done)).join('')}</div>` : ''}</li>`;
}
function take(id, k, told, mod, done) {
  const i = S.G.items[id], g = k + 1, tier = `<small>${GRADE[g]}</small>`;
  if (!id) return `<div class="take r${g} none">${tier}<i></i><b>Nothing</b></div>`;
  const [plain, cuffs] = steals('steal' + k, lootNow()), at = nextOf(j => steal(d.rolls, j, false).includes(g)), text = done ? 'Gone' : mod ? 'You Get It' : at === 0 ? 'Now' : at < 0 ? 'Not Soon' : `In ${at} Step${at > 1 ? 's' : ''}`;
  const tag = told && i ? [`button data-go="item:${id}"`, 'button'] : ['div', 'div'];
  return `<${tag[0]} class="take r${g} ${!mod && !done && at === 0 ? 'now' : ''}" title="${mod ? 'You have a mod that gives you all the items when Stealing' : `${plain}% of the Time, with Thief\u2019s Cuffs ${cuffs}%`}">${tier}${told && i ? icon(i, 46) : '<i class="secret">?</i>'}<b>${told && i ? esc(i.name) : 'Hidden'}</b><em>${text}</em></${tag[1]}>`;
}
function acts() {
  const l = Object.entries(d.moves).sort((a, b) => b[1].length - a[1].length), mostly = v => { const m = new Map(); v.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1])[0][0]; };
  return '<li class="note-row">Everything that happens uses steps: a hit, a spell, an enemy that acts. The app counts them while you play, so this list fills up by itself. An action that always uses the same number of steps is the best way to reach a step you want.</li>'
    + (l.length ? zone('What Your Actions Took', 'Only Counted When Nothing Else Happened') + l.map(([k, v]) => { const lo = Math.min(...v), hi = Math.max(...v), i = S.G.items[k]; return `<li class="line act"><span class="pic">${i ? icon(i, 26) : square(k === 'attack' ? 'Attacks' : DEEDS[S.G.acts?.[k]?.[1]])}</span><span class="nm">${esc(nameOf(k))}<small>${v.length === 1 ? 'Seen Once' : `Seen ${v.length} Times`}</small></span><b>${lo === hi ? lo : `${lo}\u2013${hi}`}<small>Step${hi > 1 ? 's' : ''}</small></b><em>${lo === hi ? v.length > 1 ? 'Always the Same' : '' : `Mostly ${mostly(v)}`}</em></li>`; }).join('') : '<li class="empty">Nothing counted yet. Cast a spell while nothing else is going on, and it appears here.</li>');
}
const thing = ([kind, v], told = true) => kind === 'gil' ? `${v.toLocaleString('en-US')} gil` : kind === 'nothing' ? 'Nothing' : S.G.items[v]?.name || 'Something';
function proof() {
  const l = [...d.guesses].reverse(), ok = l.filter(g => g[5] === 0).length;
  return '<li class="note-row">Whenever you open a treasure, the app compares what comes out with what this page said right before. That shows whether you can trust it.</li>' + (l.length ? zone('Your Last Treasures', `${ok} of ${l.length} as Foretold`) + l.map(([a, , t, said, got, late]) => `<li class="line act proof ${late === 0 ? 'yes' : ''}"><span class="pic"><i class="${late === 0 ? 'ok' : 'miss'}"></i></span><span class="nm">${esc(thing(got))}<small>${esc(S.G.areas[a] ? areaName(a) : '')}, ${dayOf(t).replace(/^on /, '')}</small></span><span class="how">${late === 0 ? 'Exactly as Predicted' : late > 0 ? `Foretold for ${late} step${late > 1 ? 's' : ''} later: something else happened in between` : `Foretold Was ${esc(thing(said))}`}</span></li>`).join('') : '<li class="empty">No treasure opened yet since the app can do this.</li>');
}
function dice() {
  const l = hoard(), c = l.filter(t => t.luck).sort((x, y) => y.here - x.here).slice(0, 4).sort((x, y) => x.i - y.i), g = k => steal(d.rolls, k, false).map(x => GRADE[x])[0] || '\u2013', h = k => steal(d.rolls, k, true).map(x => GRADE[x]).join(', ') || '\u2013';
  return `<li class="note-row">Each line is one step. The value is between 0 and 99, and low is good: a steal is rare below 3, with Thief\u2019s Cuffs below 6. A 1% chance needs a 0.</li><li><table class="dice"><thead><tr><th>Step</th><th>Value</th><th>Steal</th><th>With Cuffs</th>${c.map(t => `<th>${t.name}</th>`).join('')}</tr></thead><tbody>${d.rolls.slice(0, 100).map((r, k) => `<tr class="${r % 100 === 0 ? 'zero' : r % 100 < 3 ? 'low' : ''}"><td>${k || 'Now'}</td><td><b>${r % 100}</b></td><td>${g(k)}</td><td>${h(k)}</td>${c.map(t => `<td>${esc(what(t, treasure(t.c, d.rolls, k, t.arm)))}</td>`).join('')}</tr>`).join('')}</tbody></table></li>`;
}

// ---------------------------------------------------------------- drawing
function draw() {
  if (!S.P || root.hidden) return;
  nav.querySelectorAll('button').forEach(b => b.toggleAttribute('aria-current', false)); nav.querySelector(`[data-luck=${view}]`).setAttribute('aria-current', 'true');
  const n = pace.reduce((s, x) => s + x[1], 0), rate = n / 6, on = d?.on;
  const state = !on ? '' : acc ? 'Something Is Happening' : rate > .8 ? 'Steps Are Being Used Here All the Time' : 'No Steps Are Being Used', html = `<div class="pulse ${!on ? 'off' : acc ? 'busy' : ''}"><i></i><b>${on ? state : 'Not Connected'}</b><span>${on ? lastUse ? `The last thing that happened took ${lastUse} step${lastUse > 1 ? 's' : ''}.` : 'Nothing has happened yet since you opened this page.' : ''}</span>${on ? `<em>${d.steps.toLocaleString('en-US')} Steps While the App Watched</em>` : ''}</div>`;
  if (head.dataset.html !== html) { head.dataset.html = html; head.innerHTML = html; }
  const key = JSON.stringify([view, on, on && d.rolls[0], on && d.rolls[1], d?.area, d?.there, d?.armlets, d?.foes, lootNow().stealAll, d?.moves, d?.guesses, S.rev]);
  if (key === was) return;
  was = key;
  fill(!d ? '<li class="empty">Asking the game\u2026</li>' : !on && ['here', 'steal', 'dice'].includes(view) ? '<li class="empty">Start the game and load a save. This page then reads the random numbers directly, without you having to type in anything.</li>'
    : { here, steal: stealing, acts, proof, dice }[view]());
}
function fill(html) { // only the rows that changed, so that a button stays where it is while the numbers move on
  const t = document.createElement('template'); t.innerHTML = html;
  const old = [...ul.children], now = [...t.content.children], top = ul.scrollTop;
  now.forEach((x, i) => { if (!old[i]) ul.append(x); else if (old[i].outerHTML !== x.outerHTML) old[i].replaceWith(x); });
  old.slice(now.length).forEach(x => x.remove());
  ul.scrollTop = top;
}
