// The stream overlay: shows what the player has, never where something hidden is.
// The page is as big as the whole picture and puts itself where the game shows nothing of its own.
import { S, init, looking, hereNow, onChange, itemStats, statsAreReal, statsKnown, price, stock, esc } from './store.js';
import { goals, finish, tally, percent, helpfulKeys, objective, ownObjective } from './goals.js';
import { icon } from './icons.js';
import { brief } from './effects.js';
import { PARTS, PLACES, boxes, placeOf, flowOf, timing, ownPlace, pageTime } from './parts.js';
import { isOn } from './switches.js';
import { infoParts } from './info.js';
import { inArea } from './treasures.js';
import { watchTexts, sayIn } from './edits.js';

// a box for each place where something can stand, and one more for the goods of a shop
const roots = new Map([...PLACES, ['goods']].map(([place]) => { const e = document.createElement('main'); e.className = place === 'goods' ? 'panel goods' : place.replace('-', ' '); e.hidden = true; document.body.append(e); return [place, e]; }));
// The preview shows everything at once, also what only comes and goes on stream. The options that opened it say what is chosen there before it is saved.
const preview = new URLSearchParams(location.search).has('preview'), owner = window.parent === window ? window.opener : window.parent;
let draft = {}, base = {};
const title = (long, short) => `<h2><span>${long}</span><span>${short}</span></h2>`; // the bar has little room

const MOST = 7; // things in a list, if there is room
const INFO = [2.9, 2.7, 2.5, 2.3, 2.1, 1.9]; // how big the text of the info bar is in a thin bar
const DRAW = {
  place() {
    const L = S.live.data, a = L && Object.values(S.G.areas).find(e => e.mid === L.area), r = a && S.G.regions[a.region ?? a.inside];
    return a ? `<b>${esc(r?.name || a.name || '')}</b>${r && a.name && r.name !== a.name ? `<span>${esc(a.name)}</span>` : ''}` : ''; // the zone, then the part of it
  },
  counts() {
    const on = goals(), end = on.includes('finish') && finish(), rest = on.filter(g => g !== 'finish').map(tally);
    const steps = end && (isOn('overlaySteps') || end.story) && !end.over && !end.ready ? `<ul class="steps">${end.steps.map(s => `<li class="${s.have >= s.need ? 'ok' : ''}"><i></i>${esc(s.name)}${s.need > 1 ? `<em>${s.have}/${s.need}</em>` : ''}</li>`).join('')}</ul>` : '';
    const own = ownObjective(), goal = own || end ? `<h2>Current Objective${isOn('overlayPercent') ? ` <em>${percent()}%</em>` : ''}</h2><p class="goal">${esc(own || objective(end))}</p>${steps}` : '';
    return goal + (rest.length ? `<div class="tally">${rest.map(t => `<div><b>${t.n}</b><small>/${t.of}</small><span>${t.name}</span></div>`).join('')}</div>` : '');
  },
  recent: () => list('recent', S.P.finds.filter(r => r[3] === '' && S.G.items[r[0]]).slice(-MOST).reverse(), 'Latest Finds', 'Found'),
  seen() { // the newest visit first, and of one visit the most valuable things
    const cost = r => S.G.items[r[0]] ? price(S.G.items[r[0]]) : 0, l = S.P.finds.filter(r => r[3] === 's');
    return list('seen', l.sort((a, b) => b[2] - a[2] || cost(b) - cost(a)).slice(0, MOST), 'Latest Seen in Shops', 'In Shops');
  },
  keys() {
    const own = helpfulKeys();
    return own.length ? `${title('Key Items to Look For', 'Keys')}<ul>${own.map(i => `<li>${esc(S.G.items[i].name)}</li>`).join('')}<li class="more" hidden></li></ul>` : '';
  },
  chests() {
    const a = hereNow(), l = a ? inArea(a) : [], left = l.filter(t => t.status !== 'done').length;
    return l.length ? `${title('Treasures Left', 'Treasures')}<p><i class="box"></i>${left ? `<b>${left}</b>${l.length > 1 ? ` of ${l.length}` : ''}` : l.length > 1 ? `All ${l.length} Opened` : 'Opened'}</p>` : '';
  },
};
DRAW.info = () => infoParts().map(([k, v]) => `<p>${k ? `<small>${esc(k)}</small> ` : ''}${esc(v)}</p>`).join('');
// what the merchant sells, the most valuable things first: on every visit, also when all of it was seen before
function wares(shop, all) {
  const l = shop == null ? [] : stock(shop).now.map(id => S.G.items[id]).filter(Boolean).sort((a, b) => price(b) - price(a) || a.name.localeCompare(b.name)); 
  return l.length ? `${title(`${esc(S.G.shops[shop].name || 'In the Shop')}<em class="page"></em>`, 'In the Shop')}<ul>${l.slice(0, all ? 100 : MOST).map(i => `<li>${icon(i, 30)}<div><span class="name">${esc(i.name)}${price(i) ? ` <em class="cost">${price(i).toLocaleString('en-US')} gil</em>` : ''}</span>${facts(i) ? `<span class="brief">${facts(i)}</span>` : ''}</div></li>`).join('')}</ul>` : '';
}
const nothing = k => `<h2>${PARTS.find(p => p[0] === k)[1]}</h2><p class="none">Nothing to Show Right Now</p>`; // only in the preview
const shown = {}, newest = {};
const facts = i => i.stats && statsAreReal() && statsKnown(i.id) ? brief(itemStats(i), 24) : '';
const older = (a, b) => (+a.split(',')[2] || 0) < (+b.split(',')[2] || 0); // an earlier save was loaded, and what came after it is gone
function list(part, rows, long, short) {
  const key = r => r.slice(0, 3).join(), last = newest[part] ?? null;
  newest[part] = rows.length ? key(rows[0]) : '';
  const at = rows.findIndex(r => key(r) === last), fresh = last === null || older(newest[part], last) ? 0 : at < 0 ? rows.length : at; // how many slide in
  const html = rows.map(([id, n], k) => { const i = S.G.items[id], f = i && facts(i); return i ? `<li class="NEW${k}">${icon(i, 30)}<div><span class="name">${esc(i.name)}${n > 1 ? ` <em>\u00d7${n}</em>` : ''}</span>${f ? `<span class="brief">${f}</span>` : ''}</div></li>` : ''; }).join('');
  const text = rows.length ? `${title(long, short)}<ul>${html}</ul>` : '';
  if (same[part]?.[0] === text) return same[part][1]; // nothing new: the same page, so nothing moves on stream
  const out = text.replace(/class="NEW(\d)"/g, (_, k) => `class="${k < fresh ? 'new' : ''}"`);
  same[part] = [text, out];
  return out;
}
const same = {};

// ---------------------------------------------------------------- when each part is there
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clocks = {}, up = {}, leaving = {};
let wake, timer; // how long until a part has to go
function due(k, html) {
  const [way, seconds] = timing(k), L = S.live.data;
  if (way === 'always') return true;
  const hold = way === 'left' ? !!hereNow() && inArea(hereNow()).some(t => t.status !== 'done') : way === 'shop' && L?.shop != null;
  const news = way === 'shop' ? '' : way === 'left' || k === 'place' ? L?.area : newest[k] ?? html, c = clocks[k];
  if (c?.way !== way) clocks[k] = { way, news, hold, until: way === 'shop' ? 0 : Date.now() + seconds * 1000 };
  else {
    if (c.news !== news && !(k in newest && older(news, c.news)) || c.hold && !hold) c.until = Date.now() + seconds * 1000;
    Object.assign(c, { news, hold });
  }
  const rest = clocks[k].until - Date.now();
  if (!hold && rest > 0) wake = Math.min(wake, rest);
  return hold || rest > 0;
}
let visit = null; // the shop that is open, or was the last one
const there = () => new Map([...document.querySelectorAll('section:not(.away, [hidden])')].map(e => [e, [e.getBoundingClientRect(), e.parentNode]]));
function turn(k, e, on) { // fades a part in or out
  if (!!up[k] === on) return;
  up[k] = on;
  clearTimeout(leaving[k]);
  e.classList.remove('leaving', 'coming');
  if (on) { e.classList.remove('away'); e.classList.add('coming'); return; }
  e.classList.add('leaving');
  leaving[k] = setTimeout(() => { const was = there(); e.classList.remove('leaving'); e.classList.add('away'); settle(was); }, calm ? 0 : 700);
}
let moves = [], sides = ''; // what is moving right now, and which columns there are
function settle(was) { // the rest moves up into the free room
  for (const root of roots.values()) {
    const l = [...root.querySelectorAll('section:not(.away)')].sort((a, b) => a.style.order - b.style.order), first = /right|up/.test(root.dataset.flow) ? l.at(-1) : l[0]; // on the left or on top
    root.querySelectorAll('section').forEach(e => e.classList.toggle('first', e === first));
    root.hidden = !l.length;
  }
  fit();
  const now = document.body.className.replace(/shopping|after|plain/g, '').trim(), stayed = now === sides; sides = now;
  if (!calm && stayed) for (const [e, [r, root]] of there()) {
    const [w, before] = was.get(e) || [], x = w && w.left - r.left, y = w && w.top - r.top;
    if (before === root && (Math.abs(x) > 1 || Math.abs(y) > 1)) moves.push(e.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.3, 0, .2, 1)' }));
  }
}
function draw() {
  if (!S.P || looking() && !preview) return; // the stream keeps showing the playthrough that is played
  if (base.P !== S.P) base = { P: S.P, settings: S.P.settings, notes: S.P.notes };
  S.P.settings = { ...base.settings, ...draft.settings }; S.P.notes = { ...base.notes, ...draft.notes };
  const all = boxes(), beside = ['left', 'right'].filter(s => all.has('column-' + s)), was = there();
  const shop = !preview ? S.live.data?.shop : draft.shop ? [...S.P.met].reverse().find(i => stock(+i).now.length) : null, inside = preview ? !!draft.shop : shop != null, own = ownPlace(inside);
  if (inside || preview) visit = shop;
  clearTimeout(timer); wake = Infinity;
  const place = k => k === 'seen' && own ? 'goods' : placeOf(k), says = {};
  for (const [k] of PARTS) {
    const html = !all.get(placeOf(k))?.includes(k) || preview && own && !inside && k === 'seen' ? '' : (k === 'seen' && (inside && timing(k)[0] !== 'news' || timing(k)[0] === 'shop') && (visit != null || !preview) ? wares(visit, own) : DRAW[k]()) || (preview ? nothing(k) : '');
    says[k] = html && (preview || due(k, html)) ? html : '';
  }
  // in a shop every panel makes room, and until the goods are gone the one in the same place
  document.body.className = [preview && 'preview', preview && window.parent !== window && 'small', inside ? 'shopping' : own && says.seen && 'after', beside.length && 'beside ' + (beside[1] ? 'both' : beside[0]), isOn('overlayLine') && 'plain'].filter(Boolean).join(' ');
  roots.forEach((root, p) => { root.dataset.flow = p === 'goods' ? 'down' : flowOf(p); });
  for (const [k] of PARTS) {
    const root = roots.get(place(k)), html = says[k];
    let e = document.querySelector('section.' + k);
    if (!e) { e = document.createElement('section'); e.className = k + ' away'; }
    if (e.parentNode !== root && (html || !up[k])) root.append(e); // what fades away does so where it is
    e.style.order = Math.max(0, all.get(placeOf(k))?.indexOf(k) ?? 0);
    e.classList.toggle('marked', draft.mark === k);
    if (html && shown[k] !== html) { shown[k] = html; e.innerHTML = html; sayIn(e); if (k === 'seen') top = 0; } // otherwise leave it alone, so nothing flickers on stream
    turn(k, e, !!html);
  }
  if (wake < Infinity) timer = setTimeout(draw, Math.min(wake + 30, 2e9));
  settle(was);
}
// what does not fit is left out instead of being cut in half or covering the game: the oldest things first, then whole parts, from the bottom of the player's list up
function fit() {
  moves.forEach(m => m.cancel()); moves = [];
  document.documentElement.style.setProperty('--scale', Math.min(innerWidth / 1920, innerHeight / 1080)); // the item pictures are measured in pixels
  const out = {};
  for (const [place, root] of roots) if (!root.hidden && place !== 'goods') { const l = fitIn(root); if (l.length) out[place] = l; }
  if (preview) owner?.postMessage({ out }, location.origin);
  leaf(roots.get('goods'));
}
// The goods of a shop: all of them at once if they fit, with less room for each if that helps. Otherwise page by page.
// The room is the same in the shop and after it, so nothing changes when the player leaves
let top = 0, next = 0; // the first thing that is there right now
const DENSE = ['', 'flat', 'flat small']; // stats below the name, next to it, and the same in smaller letters
function leaf(root, step = 0) {
  clearTimeout(next);
  const e = !root.hidden && root.querySelector('section:not(.away)'), l = e ? [...e.querySelectorAll('li')] : [];
  if (!l.length) return;
  l.forEach(x => { x.hidden = false; });
  let pages;
  for (const how of DENSE) {
    e.classList.remove('flat', 'small'); if (how) e.classList.add(...how.split(' '));
    const room = root.clientHeight - (e.offsetHeight - e.querySelector('ul').offsetHeight);
    let used = 0; pages = [[]];
    for (const x of l) { const h = x.offsetHeight; if (used + h > room && pages.at(-1).length) { pages.push([]); used = 0; } pages.at(-1).push(x); used += h; }
    if (pages.length === 1) break;
  }
  const at = (Math.max(0, pages.findIndex(p => p.includes(l[top]))) + step) % pages.length, page = pages[at];
  top = l.indexOf(page[0]);
  l.forEach(x => { x.hidden = !page.includes(x); });
  e.querySelector('.page').textContent = pages.length > 1 ? `${at + 1}/${pages.length}` : '';
  if (step && !calm) page.forEach(x => x.animate([{ opacity: 0 }, { opacity: 1 }], 500));
  if (pages.length > 1) next = setTimeout(leaf, pageTime() * 1000, root, 1);
}
function fitIn(root) { // -> the parts that are left out
  const bar = root.classList.contains('bar'), style = getComputedStyle(root), gap = parseFloat(style.columnGap) || 0, room = bar ? root.clientWidth - 2 * parseFloat(style.paddingLeft) : root.clientHeight;
  const li = k => [...root.querySelectorAll(`section.${k}:not(.away) li:not(.more)`)], keys = li('keys'), more = root.querySelector('.keys:not(.away) .more'), lists = [li('seen'), li('recent')].filter(l => l.length), pieces = [...root.querySelectorAll('.info:not(.away) p')];
  const parts = [...lists.map(l => l[0].closest('section')), ...(more ? [more.closest('section')] : [])];
  [...lists.flat(), ...keys, ...parts, ...pieces].forEach(e => { e.hidden = false; }); if (more) more.hidden = true;
  root.classList.remove('short');
  if (!bar) for (const e of lists.flat()) { const f = e.querySelector('.brief'); e.classList.remove('slim'); if (f) e.classList.toggle('slim', f.offsetWidth > f.parentNode.offsetWidth + 1); } // its numbers are too long for this place
  const sections = [...root.querySelectorAll('section:not(.away)')], tight = () => { const l = sections.filter(e => !e.hidden); return l.reduce((n, e) => n + (bar ? e.offsetWidth : e.offsetHeight), gap * (l.length - 1)) > room + 1; };
  if (bar) for (const size of INFO) { root.style.setProperty('--info', size + 'rem'); if (!tight()) break; } // as big as possible
  const old = []; for (let k = MOST - 1; k > 0; k--) for (const l of lists) if (l[k]) old.push(l[k]); // from both lists alike
  const whole = parts.sort((a, b) => b.style.order - a.style.order).flatMap(p => more && p.contains(more) ? [...keys.slice(-3), p] : [p]), short = () => root.classList.add('short'); // short: names only
  const few = -2 * lists.length || old.length; // three keys say as much as the third thing in a list
  const spare = [...old.slice(0, few), ...keys.slice(0, -3), ...old.slice(few), ...(bar ? [short, ...whole] : [...whole, short]), ...pieces.slice(1).reverse()];
  let gone = 0;
  while (tight() && spare.length) {
    const e = spare.shift();
    if (e === short) { short(); continue; }
    e.hidden = true;
    if (keys.includes(e)) { more.hidden = false; more.textContent = ++gone === keys.length ? gone : `+${gone}`; } // no room for names: at least say how many
  }
  return [...sections.filter(e => e.hidden).map(e => e.classList[0]), ...(pieces.some(e => e.hidden) ? ['info'] : []), ...(tight() ? ['more'] : [])];
}
// OBS keeps this page open for days: when the app comes back as a newer version, the page loads itself again
let version = null, gone = false;
async function sameVersion() {
  try { const now = (await (await fetch('/api/version')).json()).build; if (version && now !== version) location.reload(); version = now; } catch { /* it is just starting: asked again the next time */ }
}
onChange(() => { if (S.online && gone) sameVersion(); gone = !S.online; });
if (preview && owner) {
  addEventListener('message', e => { if (e.origin === location.origin && e.source === owner && e.data?.overlay) { draft = e.data.overlay; draw(); } });
  owner.postMessage('overlay ready', location.origin);
}
sameVersion();
onChange(watchTexts); onChange(draw);
addEventListener('resize', () => { if (S.P) fit(); });
init().then(() => { watchTexts(); draw(); });
