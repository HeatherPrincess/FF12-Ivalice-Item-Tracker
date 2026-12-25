// Left Behind: good things the player never had although they came close, and what kept them from getting each.
// It gives away where things are, so it stays closed until the game is beaten, unless the player says twice that they want to see it.
import { S, had, met, visited, isDone, status, beaten, chestsOf, chestsKnown, chestOpened, prizes, stock, itemStats, price, areaOpen, isRevealed, openWorld, foesKnown, statsAreReal, esc } from './store.js';
import { icon } from './icons.js';
import { showing } from './panel.js';
import { areaName, checkTitle, bossName, kindName, nounOf } from './words.js';
import { wares, carriers } from './bazaar.js';
import { defeats } from './log.js';

const WHY = { chest: ['Treasures Left Closed', 'Left Closed'], luck: ['Bad Luck', 'Bad Luck'], buy: ['Seen, but Not Bought', 'Not Bought'], shop: ['Merchants Never Met', 'Never Met'], quest: ['Quests Not Finished', 'Not Finished'], hunt: ['Hunts and Bosses', 'Not Defeated'],
  foe: ['Carried by Enemies', 'Never Got It'], bazaar: ['Bazaar Goods', 'Not Made'], near: ['In the Next Area', 'In the Next Area'] };
const root = document.getElementById('left-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), ul = root.querySelector('.list');
let why = '', kind = '', words = '', asking = false;

head.innerHTML = `<input class="narrow" type="search" placeholder="Filter by Item or Place" aria-label="Filter by Item or Place" autocomplete="off">
  <div class="types">${['', 'Weapons', 'Armor', 'Accessories', 'Magicks', 'Technicks', 'Key Items'].map(k => `<button data-only="${k}">${k || 'All'}</button>`).join('')}</div><p></p>`;
const again = () => { renderLeft(); ul.scrollTop = 0; };
head.addEventListener('input', e => { if (e.target.matches('.narrow')) { words = e.target.value; again(); } });
root.addEventListener('click', e => {
  const w = e.target.closest('[data-why]'), k = e.target.closest('[data-only]'), a = e.target.closest('[data-sure]');
  if (w) { why = w.dataset.why; again(); }
  if (k) { kind = k.dataset.only; again(); }
  if (a) { asking = a.dataset.sure === 'ask'; renderLeft(); }
});

export const won = () => !!(S.live.data || S.P.last)?.victory || isRevealed('won');
const open = () => won() || isRevealed('left');

// ---------------------------------------------------------------- how good is it? As a place among all things of its kind, 0 to 1
const GEAR = ['Weapons', 'Armor', 'Accessories', 'Magicks', 'Technicks'];
const slot = i => i.cat === 'Key' ? 'Key Items' : kindName(i) !== 'Armor' ? kindName(i) : itemStats(i)?.kind === 'shield' ? 'shield' : itemStats(i)?.type || 'Armor';
const power = i => { const s = itemStats(i) || {}; return s.kind === 'weapon' ? s.atk : s.kind === 'shield' ? (s.evade || 0) + (s.mevade || 0) : s.kind === 'armor' ? (s.def || 0) + (s.mres || 0) : price(i); };
const WORD = { Weapons: 'weapon', shield: 'shield', Accessories: 'accessory' };
let ranks = null, best = null, rankedFor = null;
function rank() {
  if (rankedFor === S.w) return;
  rankedFor = S.w; ranks = new Map(); best = {};
  const by = {};
  for (const i of Object.values(S.G.items)) if (GEAR.includes(kindName(i)) && itemStats(i)?.kind !== 'ammo') (by[slot(i)] ??= []).push(i);
  for (const [k, l] of Object.entries(by)) { l.sort((a, b) => power(a) - power(b)); l.forEach((i, n) => ranks.set(i.id, l.length > 1 ? n / (l.length - 1) : .5)); best[k] = Math.max(0, ...l.filter(i => had(i.id)).map(power)); }
}

// ---------------------------------------------------------------- every way to it that was close, the closest first
let made = null, rows = [];
function ways() { // -> Map(item, [{ why, near: 0 = closest, text, place, go }])
  const out = new Map(), I = S.G.items, add = (id, w) => { const i = I[id]; if (!i || had(id) || !ranks.has(id) && !(i.cat === 'Key' && won())) return; if (!out.has(id)) out.set(id, []); out.get(id).push(w); };
  const door = new Set(S.P.areas.flatMap(a => S.G.areas[a]?.exits?.flatMap(x => x.to) || []).filter(a => S.G.areas[a] && !visited(a)));
  const far = a => visited(a) ? 0 : door.has(a) ? areaOpen(a) ? 3 : 5 : null, next = a => areaOpen(a) ? 'Next to a Place You Have Been To' : 'Next to a place you have been to, but the way is still closed';
  if (chestsKnown()) for (const a of Object.keys(S.G.areas)) {
    const f = far(a); if (f == null) continue;
    chestsOf(a).forEach((c, i) => {
      if (c.gilChance >= 100) return;
      const opened = chestOpened(a, c), once = c.flag !== 255, share = (l, id, x, y) => Math.round((100 - c.gilChance) * ((l[0] === id ? x : 0) + (l[1] === id ? y : 0)) / 100);
      for (const [l, x, y, armlet] of [[c.items, 50, 50, false], [c.rare, 95, 5, true]]) for (const id of new Set(l)) {
        const p = share(l, id, x, y), chance = p === 100 && !armlet ? '' : ` (${p}%${armlet ? ' with the Diamond Armlet On' : ' chance'})`;
        if (!p || armlet && c.items.includes(id)) continue;
        add(id, { why: f ? 'near' : opened ? 'luck' : 'chest', near: f + (opened ? 2 : 0) + (armlet ? 3 : 0) + (once ? 0 : 1) + (p < 10 ? 1 : 0), text: opened ? `You opened the treasure, but got something else${chance}` : f ? `In a treasure there${chance}. ${next(a)}` : once ? `You left the treasure closed${chance}` : `In a treasure that comes back${chance}`, place: areaName(a), go: f ? `area:${a}` : `chest:${a}:${i}` });
      }
    });
  }
  const pz = prizes() || {};
  for (const c of S.G.checks) {
    if (isDone(c) || !pz[c.id]) continue;
    const at = c.where?.map(w => w.area).filter(a => S.G.areas[a]) || [], a = at.find(visited) || at.find(a => far(a) != null), f = a ? far(a) : null, boss = S.G.bosses.find(b => b.check === c.id);
    if (f == null || boss && beaten(boss)) continue;
    const can = status(c) !== 'locked';
    for (const [id] of pz[c.id].items) add(id, { why: f ? 'near' : c.hunt || boss ? 'hunt' : 'quest', near: f + (can ? 1 : 4), text: (c.hunt ? `Reward for the Hunt ${c.hunt}` : boss ? `Reward for Defeating ${bossName(boss)}` : checkTitle(c)) + (f ? `. ${next(a)}` : can ? won() ? '. You could have done it' : '. You can do it now' : won() ? '. It was not possible yet' : '. Not possible yet'), place: areaName(a), go: `check:${c.id}` });
  }
  S.G.shops.forEach((s, i) => {
    if (!s.at.length) return;
    const known = met(i), a = s.at.find(visited) || s.at.find(a => far(a) != null); if (!known && !a) return;
    const f = known ? 0 : far(a);
    for (const id of stock(i).now) if (I[id]) add(id, { why: known ? 'buy' : f ? 'near' : 'shop', near: f + (known ? 1 : 2), text: known ? `${s.name} had it for ${price(I[id]).toLocaleString('en-US')} gil` : f ? `A merchant there sells it. ${next(a)}` : `${s.name} sells it, but you never talked to them`, place: areaName(known ? s.at.find(visited) || s.at[0] : a), go: known || !f ? `shop:${i}` : `area:${a}` });
  });
  for (const g of S.G.gifts) {
    const a = (openWorld() && g.now || g.at).find(visited); if (!a) continue;
    for (const id of g.item ? [g.item] : (pz[g.reward]?.items || []).map(x => x[0])) add(id, { why: 'quest', near: 2, text: g.how, place: areaName(a), go: `area:${a}` });
  }
  for (const w of wares()) if (w.status !== 'done') for (const [id] of w.gives) {
    const ready = w.status === 'open', some = w.needs.filter(x => x.have).length;
    if (ready || some) add(id, { why: 'bazaar', near: ready ? 0 : w.part >= .5 ? 2 : 4, text: ready ? `${w.name} was ready in the Bazaar for ${w.gil.toLocaleString('en-US')} gil` : `${w.name} in the Bazaar: loot still missing: ${w.needs.filter(x => x.have < x.n).map(x => `${x.n - x.have} ${I[x.id]?.name}`).join(', ')}`, place: 'Bazaar', go: `ware:${w.i}` });
  }
  if (foesKnown()) for (const id of ranks.keys()) if (!had(id)) for (const f of carriers(id).sort((x, y) => y.c - x.c).slice(0, 3)) {
    const k = defeats(f.name)?.n || 0, how = { drop: 'drops it', steal: 'can be stolen from', poach: 'can be poached for it' }[f.way];
    add(id, { why: 'foe', near: (f.c >= 20 ? 2 : f.c >= 5 ? 3 : 5) - (k > 5 ? 1 : 0), text: (f.way === 'steal' ? `Can be stolen from ${f.name} (${f.c}%)` : `${f.name} ${how} (${f.c}%)`) + (f.needs ? `, with the ${I[f.needs]?.name || 'Right Item'}` : '') + (k ? f.way === 'drop' ? `. You defeated ${k > 253 ? 'more than 253' : k} and never got it` : `. You defeated ${k > 253 ? 'more than 253' : k}` : '. You never defeated one'), place: areaName(f.a), go: `foe:${f.name}@${f.a}` });
  }
  return out;
}
function all() {
  if (made === S.w) return rows;
  rank(); made = S.w;
  rows = [...ways()].map(([id, l]) => {
    const item = S.G.items[id], key = item.cat === 'Key', p = power(item), k = slot(item);
    l.sort((a, b) => a.near - b.near);
    return { id, item, key, ways: l, worth: key ? 1 : ranks.get(id), better: !key && statsAreReal() && itemStats(item)?.kind && k !== 'Accessories' && p > best[k] ? `Better than Any ${WORD[k] || k.toLowerCase()} You Had` : '' };
  }).sort((a, b) => b.worth - a.worth || a.ways[0].near - b.ways[0].near || a.item.name.localeCompare(b.item.name));
  return rows;
}

// ---------------------------------------------------------------- drawing
const line = (r, w, sel) => `<li><button class="line missed" data-go="${esc(w.go)}" ${w.go === sel ? 'aria-current="true"' : ''}>${icon(r.item, 30)}<span class="nm">${esc(r.item.name)}<small${r.better ? ' class="better"' : ''}>${esc(r.better || (r.key ? 'Key Item' : itemStats(r.item)?.type || kindName(r.item).replace(/s$/, '')))}</small></span><span class="how">${esc(w.text)}<small>${esc(w.place)}${r.ways.length > 1 ? `, and ${r.ways.length - 1} More ${r.ways.length > 2 ? 'ways' : 'way'}` : ''}</small></span><em>${WHY[w.why][1]}</em></button></li>`;
export function renderLeft() {
  if (!S.P) return;
  const l = all(), yes = open();
  root.classList.toggle('shut', !yes);
  head.querySelector('.types').hidden = head.querySelector('.narrow').hidden = !yes;
  if (!yes) {
    nav.innerHTML = '<button aria-current="true"><span>Not Yet</span></button>';
    head.querySelector('p').textContent = '';
    ul.innerHTML = `<li class="gate"><h2>What You Left Behind</h2><p>The good loot you walked past in this ${nounOf().toLowerCase()} and how close you were: treasures left closed, merchants you never met, quests and Hunts you did not finish, enemies that never dropped it, and what waited one door further.</p>
      <p>It opens by itself once you have beaten the game, because it tells where things are.</p><p>${asking ? '<span class="sure" role="alertdialog"><b>This gives away where many items are. Really look now?</b><span><button class="btn" data-sure="no">No</button> <button class="btn" data-act="reveal:left" data-sure="no">Yes, Show It</button></span></span>' : '<button class="btn" data-sure="ask">Look Now Anyway</button>'}</p></li>`;
    return;
  }
  const w = words.toLowerCase().split(/\s+/).filter(Boolean), { kind: k, id } = showing(), sel = `${k}:${id}`;
  const way = r => why ? r.ways.find(x => x.why === why) : r.ways[0], fits = r => (!kind || (r.key ? 'Key Items' : kindName(r.item)) === kind) && w.every(x => `${r.item.name}\n${way(r)?.place}\n${way(r)?.text}`.toLowerCase().includes(x));
  nav.innerHTML = [['', 'Everything', l.length], ...Object.entries(WHY).map(([k, [n]]) => [k, n, l.filter(r => r.ways.some(x => x.why === k)).length])].map(([k, n, c]) => `<button data-why="${k}" ${k === why ? 'aria-current="true"' : ''}><span>${n}</span><b>${c}</b></button>`).join('');
  head.querySelectorAll('[data-only]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.only === kind); b.hidden = b.dataset.only === 'Key Items' && !won(); });
  const shown = l.filter(r => way(r) && fits(r)), zones = [['The Best You Missed', r => r.worth >= .8 && !r.key], ['Good to Have', r => r.worth >= .5 && r.worth < .8], ['The Rest', r => r.worth < .5], ['Key Items', r => r.key]];
  head.querySelector('p').innerHTML = `${shown.length} Left Behind${won() ? '' : ' <button class="link" data-act="hide:left">Hide It Again</button>'}`;
  ul.innerHTML = zones.map(([n, f]) => { const z = shown.filter(f); return z.length ? `<li class="zone"><h3>${n}<span>${z.length}</span></h3></li>${z.slice(0, 150).map(r => line(r, way(r), sel)).join('')}` : ''; }).join('') || `<li class="empty">${words || kind || why ? 'Nothing matches these filters.' : 'Nothing left behind: whatever you came close to, you took.'}</li>`;
}
