// Where an item is, as far as the player knows by now: where they got it, merchants they met, treasures they opened or may look into,
// rewards they earned and enemies they met. Everything else could spoil something, so it stays behind a button (see panel.js).
import { S, had, hereNow, chestsOf, chestsKnown, chestOpened, chestNeed, insideShown, isDone, price, esc } from './store.js';
import { sign } from './icons.js';
import { areaName, checkTitle } from './words.js';
import { cap } from './caps.js';
import { carriers, heldBy, sellers, helps, wares, tells } from './bazaar.js';
import { showLoot } from './enemies.js';

const HERE = 'You Got It Here', FOE = '<b class="foe"></b>';
const line = (go, pic, name, small, end, mine) => `<button class="place two pic${mine ? ' mine' : ''}" data-go="${esc(go)}"><i class="at">${pic}</i><span>${esc(name)}<small>${esc(small)}</small></span><em>${esc(end)}</em></button>`;
const spot = a => areaName(a) + (hereNow() === a ? ', You Are Here' : '');
const chestName = (a, i) => `Treasure${chestsOf(a).length > 1 ? ` ${i + 1}` : ''}`;
// one treasure: its picture says whether it is open
export function chestRow({ area: a, i, rare }, end) {
  const c = chestsOf(a)[i], open = !!chestOpened(a, c), far = !open && !chestNeed(a, c);
  return line(`chest:${a}:${i}`, `<b class="pip ${open ? 'done' : far ? 'locked' : 'open'}"></b>`, chestName(a, i), spot(a) + (rare ? ', Only with the Diamond Armlet On' : ''), end || (open ? 'Opened' : far ? 'Cannot Be Reached Yet' : 'Not Opened Yet'), end === HERE);
}
export function shopRow(i, known, bought) {
  const s = S.G.shops[i], cost = known ? price(S.G.items[known]) : 0;
  return line(`shop:${i}`, sign(s.sign, 24), known ? s.name : 'Undiscovered Merchant', spot(s.at[0]) + (bought ? ', You Bought It Here' : ''), cost ? `${cost.toLocaleString('en-US')} gil` : '', bought);
}
// -> { rows: the places the player knows, the most useful one first, rest: the sources that are not among them, foes and made: what the rows say already }
export function placesOf(id, src) {
  const last = how => S.P.finds.findLast(r => r[0] === id && r[3] === how)?.[4], at = last(''), from = last('b'), item = S.G.items[id];
  const got = [], shops = [], shut = [], opened = [], foes = [], done = new Set();
  const all = chestsKnown() ? Object.keys(S.G.areas).flatMap(a => chestsOf(a).map((c, i) => ({ area: a, i, c, rare: !c.items.includes(id) })).filter(({ c }) => c.gilChance < 100 && (c.items.includes(id) || c.rare.includes(id)) && insideShown(a, c))) : [];
  const mine = all.filter(t => t.area === at && chestOpened(t.area, t.c)); // with two of them nobody can say which one it was
  for (const t of all) { const it = mine.length === 1 && mine[0] === t; (it ? got : chestOpened(t.area, t.c) ? opened : shut).push(chestRow(t, it ? HERE : chestOpened(t.area, t.c) && !had(id) ? 'Gave Something Else' : '')); done.add(`${t.area}:${t.i}`); }
  for (const i of [...new Set([...sellers(id), ...(from && S.G.shops[from]?.at.length ? [+from] : [])])]) { (String(i) === from ? got : shops).push(shopRow(i, id, String(i) === from)); done.add('shop' + i); }
  let sure = mine.length > 0;
  for (const s of src || []) {
    if (s.check && isDone(s.check)) { const a = s.check.spot?.area; got.push(line('check:' + s.check.id, '<b class="pip done"></b>', checkTitle(s.check), a ? spot(a) : s.check.area, HERE, true)); done.add(s); sure ||= a === at; }
    else if (s.gift && had(id) && s.at.includes(at)) { got.push(line('area:' + at, '<b class="pip done"></b>', cap(s.gift.how), spot(at), HERE, true)); done.add(s); sure = true; }
  }
  const by = S.G.areas[at] && !sure ? [...new Set(heldBy(id).filter(h => h.areas.has(at)).map(h => h.f.name))] : []; // then it came from an enemy
  if (by.length === 1) got.unshift(line(`foe:${by[0]}@${at}`, FOE, by[0], spot(at), HERE, true));
  else if (S.G.areas[at] && !sure) got.unshift(line('area:' + at, by.length ? FOE : '<b class="pip done"></b>', by.length ? 'Dropped by an Enemy or Stolen' : 'Found on the Way', spot(at), HERE, true));
  const held = item.cat === 'Loot' && helps() || showLoot() ? carriers(id) : [];
  for (const f of held) if (f.name !== by[0] || by.length > 1) foes.push(line(`foe:${f.name}@${f.a}`, FOE, f.name, spot(f.a), `${f.c}% ${cap(f.way)}`));
  const made = wares().filter(w => w.gives.some(x => x[0] === id) && tells(w)); // recipes that are no secret any more
  const near = l => l.sort((a, b) => b.includes(', You Are Here') - a.includes(', You Are Here'));
  return { rows: [...got, ...near(shops), ...near(shut), ...foes, ...opened], made, foes: new Set(held.map(f => f.name)),
    rest: (src || []).filter(s => !done.has(s) && !(s.area && done.has(`${s.area}:${s.i}`)) && !(s.shop != null && done.has('shop' + s.shop))) };
}
