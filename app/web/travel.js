// How to get somewhere: the ways between all areas, what closes them, and the crystals, skyferries and landing places that make them shorter.
// tools/travel.py collects them from the scripts of the game and the Randomizer's own rules.
import { S, visited, countNow, openWorld, hereNow, happened, isDone, waysTo, FIGHTS, label, esc } from './store.js';
import { check, req, mentions } from './logic.js';
import { upper } from './caps.js';

const STONE = '2000'; // Teleport Stone
const T = () => S.G.travel, bare = n => n.replace('*', ''), A = n => S.G.areas[bare(n)];
const regionOf = n => A(n)?.home ?? null;
const COST = { walk: 1, door: 1, lift: .6, warp: .6, boat: 1.2, hidden: 1.4, ride: 2, talk: 2, inside: .2, story: 6, crystal: 2.5, strahl: 3.5, ferry: 4 }, STRIDE = 130;
const HUBS = ['crystal', 'strahl', 'ferry'];
export const HUB_NAME = { crystal: 'Orange Crystals', strahl: 'Strahl', ferry: 'Skyferry' };

// ---------------------------------------------------------------- the network
let net = null, mode = null; // node -> the ways that leave it. A node is an area, or area* for the second half of one that an obstacle cuts in two
const away = (p, q) => p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) / STRIDE : .8;
const nearest = (l, p) => p ? l.reduce((m, x) => Math.hypot(x[0] - p[0], x[1] - p[1]) < Math.hypot(m[0] - p[0], m[1] - p[1]) ? x : m, l[0]) : l[0];
const half = (a, p) => { const l = T().halves[a]; return l && p && nearest(l, p)[2] ? a + '*' : a; };
function build() {
  net = new Map(); mode = S.P.mode;
  const put = w => { net.set(w.f, [...net.get(w.f) || [], w]); }, back = new Map();
  for (const [f, t, , x, z] of T().ways) if (x != null) { const k = t + '>' + f; back.set(k, [...back.get(k) || [], [x, z]]); }
  for (const [f, t, kind, x, z, words = '', need = '', why = ''] of T().ways) {
    const at = x != null ? [x, z] : null, l = back.get(f + '>' + t);
    put({ f, t, kind, at, to: l ? nearest(l, at) : null, words: openWorld() ? words : words.replace('needs the Crescent Stone', 'only opens in the story'), need, why });
  }
  const { crystals, gates, menu, anchors, ports, flights } = T(); // menu: what the game itself calls each destination
  for (const a of Object.keys(gates)) for (const b of Object.keys(gates)) if (a !== b) put({ f: half(a, crystals[a]), t: half(b, crystals[b]), kind: 'crystal', at: crystals[a] || null, to: crystals[b] || null, words: `Touch the Orange Crystal and ${menu?.[b] ? `Choose \u201c${menu[b]}\u201d` : 'Teleport'}`, need: `I(${gates[b]})`, why: '' });
  if (openWorld()) for (const [a, [n, ...p]] of Object.entries(anchors)) for (const [b, [m, ...q]] of Object.entries(anchors)) {
    const keys = Math.max(n, m), rain = b === 'sav_f02' ? '|I(80E0)' : '';
    if (a !== b) put({ f: half(a, p), t: half(b, q), kind: 'strahl', at: p.length ? p : null, to: q.length ? q : null, words: ports[a] ? 'Choose the Strahl at the counter for Private Airships' : 'Touch the Anchor and fly with the Strahl', need: rain ? `AND(I(2118|${keys})${rain})` : `I(2118|${keys})`, why: `The Strahl lands there once you have ${keys} Systems Access Key${keys > 1 ? 's' : ''}` });
  }
  for (const [p, q] of flights) for (const [a, b] of [[p, q], [q, p]]) put({ f: a, t: b, kind: 'ferry', at: null, to: null, words: 'Take the Skyferry', need: openWorld() ? `AND(I(${ports[a]})|I(${ports[b]}))` : '', why: 'The Skyferry needs the Aeropasses of both cities' });
}

// ---------------------------------------------------------------- what is open right now
const beatenNamed = n => S.G.bosses.some(b => b.name === n && (S.P.beaten.includes(b.id) || b.check && isDone({ id: b.check })));
const own = id => id.startsWith('V:') ? +visited(id.slice(2)) : id.startsWith('N:') ? +!S.P.beaten.includes(id.slice(2)) : id === 'Defeat Tiamat' ? +beatenNamed('Tiamat') : S.w.have(id) || 0;
let world = null, at = null;
function now() { if (at !== S.w || mode !== S.P.mode) { at = S.w; world = { have: own }; kept.clear(); if (mode !== S.P.mode) build(); for (const l of net.values()) for (const w of l) state(w); } }
const price = n => { // how many things are still missing for a requirement
  if (check(n, world)) return 0;
  if (n.t === 'item') return /^[VN]:/.test(n.id) ? 1 : S.G.items[n.id] || !(n.id in S.w.got) && n.n > 1 ? Math.max(1, n.n - own(n.id)) : waysTo(`I(${n.id})`)[0]?.need.size || 2;
  const l = n.of.map(price).sort((a, b) => a - b);
  return (n.t === 'all' ? l : l.slice(0, n.n)).reduce((a, b) => a + b, 0);
};
const say = n => n.t === 'item' ? /^[VN]:/.test(n.id) ? [] : [(S.G.items[n.id]?.name || (/^I?Defeat/.test(n.id) ? label(n.id) : { Esper: 'Espers', HenneChocobo: S.G.items['80E9'].name, MosphoranChocobo: S.G.items['80EE'].name }[n.id] || label(n.id))) + (n.n > 1 ? ` \u00d7${n.n}` : '')]
  : (n.t === 'all' ? n.of.filter(x => !check(x, world)) : [...n.of].sort((a, b) => price(a) - price(b)).slice(0, 1)).flatMap(say);
export const lacking = r => { const l = [...new Set(r.shut.flatMap(w => say(req(w.need))))]; return l.length ? `Needs ${l.join(', ')}` : 'Closed'; };
const missingOf = r => new Set(r.shut.flatMap(w => say(req(w.need))));
const missingFor = r => [...new Set(r.shut.map(w => w.need))].reduce((n, x) => n + price(req(x)), 0);
function state(w) { // open: it can be used; first: what has to be done before; lacks: the pieces that are missing
  if (!openWorld() && w.kind !== 'crystal') { w.open = true; w.first = []; return; } // there the story opens the ways
  const n = req(w.need);
  w.open = check(n, world);
  w.never = !w.open && [...mentions(n)].some(id => id.startsWith('V:') && !own(id)); // it only opens from the other side
  w.price = w.open ? 0 : price(n);
  w.first = w.open && w.need ? [...mentions(n)].filter(id => id in FIGHTS && !happened(id)) : [];
}
export const openWay = w => { now(); return net.get(w[0])?.find(x => x.t === w[1] && x.kind === w[2] && (w[3] == null || x.at?.[0] === w[3]))?.open; };

// ---------------------------------------------------------------- the search: from the way one came in to the next one, so that long walks inside an area count as well
const SHUT = 60;
function find(from, goal, { use = HUBS, closed = false, ban = new Set(), worn = new Set() } = {}) {
  const best = new Map(), heap = []; // a state: { w: the way that was taken last, or the start itself, m: which of HUBS were used, c: what it cost, p: the state before }
  const push = s => { let i = heap.push(s) - 1; while (i) { const p = i - 1 >> 1; if (heap[p].c <= heap[i].c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l].c < heap[m].c) m = l; if (r < heap.length && heap[r].c < heap[m].c) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const better = (w, m, c) => { let l = best.get(w); if (!l) best.set(w, l = Array(8).fill(Infinity)); for (let k = 0; k < 8; k++) if ((k & m) === k && l[k] <= c) return false; l[m] = c; return true; };
  for (const n of from.nodes) { const w = { start: true, t: n, to: from.pos, kind: '' }; better(w, 0, 0); push({ w, m: 0, c: 0, p: null }); }
  let end = null, total = Infinity;
  while (heap.length) {
    const s = pop(), { w: at, c, m } = s;
    if (c > best.get(at)[m]) continue;
    if (c >= total) break;
    if (goal.nodes.includes(at.t)) { const sum = c + (goal.pos ? away(at.to, goal.pos) : 0); if (sum < total) { total = sum; end = s; } continue; }
    for (const w of net.get(at.t) || []) {
      const hub = HUBS.indexOf(w.kind), bit = hub < 0 ? 0 : 1 << hub; // no way takes the Strahl twice, for example
      if (bit && (!use.includes(w.kind) || m & bit) || ban.has(w.need) && !w.open) continue;
      if (!w.open && (!closed || w.never || w.kind === 'crystal')) continue; // a crystal that was never touched is no help
      const d = c + (w.kind === 'inside' ? 0 : away(at.to, w.at)) + COST[w.kind] + 6 * w.first.length + (w.open ? 0 : SHUT * w.price) + (worn.has(w) ? 5 : 0);
      if (better(w, m | bit, d)) push({ w, m: m | bit, c: d, p: s });
    }
  }
  if (!end) return null;
  const steps = [];
  for (let s = end; !s.w.start; s = s.p) steps.unshift(s.w);
  return { steps, cost: total, shut: steps.filter(w => !w.open), used: [...new Set(steps.map(w => w.kind).filter(k => HUBS.includes(k)))] };
}

// ---------------------------------------------------------------- from here to there
let came = ['', '']; // the area the player is in, and the one before: that tells the half of a divided one
export function entered(a) { if (a && a !== came[1]) came = [came[1], a]; }
const twin = a => T().same[a] || a;
export function origin() { // { a, nodes, sure }: where the player is; when the game is closed, where they were
  const lately = S.P.last.area && Object.keys(S.G.areas).find(a => S.G.areas[a].mid === S.P.last.area), a = twin(hereNow() || lately || 'rbn_a18');
  now();
  if (!net.has(a)) return { a: 'rbn_a18', nodes: ['rbn_a18'], pos: null, sure: false };
  const w = T().halves[a] && came[1] === a && [...net.values()].flat().filter(w => bare(w.t) === a && bare(w.f) === came[0]), n = w && new Set(w.map(x => x.t));
  return { a, nodes: n?.size === 1 ? [...n] : T().halves[a] ? [a, a + '*'] : [a], pos: n?.size === 1 && w[0].to || null, sure: !!hereNow() };
}
const rooms = a => /^r\d+$/.test(a) ? S.G.regions[+a.slice(1)].rooms.map(twin).filter(x => net.has(x) || net.has(x + '*')) : null; // r12: any area of that region
export const onNet = a => { now(); return rooms(a) ? rooms(a).length > 0 : net.has(twin(a)) || net.has(a + '*'); };
const kept = new Map(), keyOf = steps => steps.filter(w => w.kind !== 'inside').map(w => (HUBS.includes(w.kind) ? w.kind[0] : '') + bare(w.t)).join('>');
// every sensible way to an area, or to a spot in it: { there, from, open: [route], shut: [route] }; null if the app knows none
export function waysThere(a, pos = null) {
  if (!S.G.travel || !onNet(a)) return null;
  const from = origin(), key = `${from.nodes}>${a}${pos || ''}`;
  if (kept.has(key)) return kept.get(key);
  const goal = { pos, nodes: rooms(a)?.flatMap(x => T().halves[x] ? [x, x + '*'] : [x]) || (a => T().halves[a] ? pos ? [half(a, pos)] : [a, a + '*'] : [a])(twin(a)) }, open = [], shut = [];
  const add = (l, r) => { if (!r) return null; r.key = keyOf(r.steps); if (!l.some(o => o.key === r.key)) l.push(r); return r; };
  let out;
  if (from.nodes.some(n => goal.nodes.includes(n))) out = { there: true, from, open, shut };
  else {
    add(open, find(from, goal));
    const foot = add(open, find(from, goal, { use: [] }));
    for (const h of HUBS) add(open, find(from, goal, { use: [h] }));
    if (foot && foot.steps.length > 3) { // another way on foot, if it is really another one and not much longer
      const other = find(from, goal, { use: [], worn: new Set(foot.steps) });
      if (other && other.cost < foot.cost * 1.7 + 25 && other.steps.filter(w => foot.steps.includes(w)).length < foot.steps.length * .6) { other.again = true; add(open, other); }
    }
    open.sort((x, y) => x.cost - y.cost);
    const top = open[0]?.cost ?? Infinity;
    out = { from, there: false, open: open.filter((r, i) => !i || !r.used.length || r.cost < top * 2 + 8).slice(0, 5), shut };
    const ban = new Set();
    for (let n = 0; n < (open.length ? 2 : 4); n++) { // what is closed, and would be a way as well
      const r = find(from, goal, { closed: true, ban });
      if (!r || !r.shut.length) break;
      if (!open.length || r.cost - SHUT * r.shut.reduce((n, w) => n + w.price, 0) < top * .6) add(shut, r);
      for (const w of r.shut) ban.add(w.need);
    }
    shut.sort((x, y) => missingFor(x) - missingFor(y) || x.cost - y.cost);
    const lack = new Map(shut.map(r => [r, missingOf(r)])); // a way that takes the same things as another one and then some is no use
    out.shut = shut.filter((r, i) => !shut.slice(0, i).some(o => [...lack.get(o)].every(x => lack.get(r).has(x))));
  }
  kept.set(key, out);
  return out;
}

// ---------------------------------------------------------------- in words
const ROSE = ['East', 'South-East', 'South', 'South-West', 'West', 'North-West', 'North', 'North-East'];
export function side(a, p) { // in which part of an area something lies, as the map shows it
  const e = a && A(a), l = e?.layers; if (!p || !l || e.region == null || e.nomap) return '';
  const x0 = Math.min(...l.map(q => q.x0)), x1 = Math.max(...l.map(q => q.x0 + q.w)), z0 = Math.min(...l.map(q => q.z0)), z1 = Math.max(...l.map(q => q.z0 + q.h));
  const dx = (p[0] - (x0 + x1) / 2) / Math.max(1, x1 - x0) * 2, dz = (p[1] - (z0 + z1) / 2) / Math.max(1, z1 - z0) * 2;
  return Math.hypot(dx, dz) < .3 ? 'middle' : ROSE[(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8];
}
const nameOf = a => A(a)?.name || 'Unnamed Place', zone = a => S.G.regions[regionOf(a)]?.name || '';
export function stepText(w) { // what to do to take this way
  const s = side(w.f, w.at), where = s === 'middle' ? ' in the middle' : s ? ` in the ${s}` : '';
  if (w.words) return w.words + (HUBS.includes(w.kind) || w.kind === 'story' || / at | in the | on the map/.test(w.words) ? '' : where);
  return w.kind === 'door' ? `Door${where}` : w.kind === 'lift' ? `Lift${where}` : w.kind === 'warp' ? 'Touch the Waystone' : `Exit${where}`;
}
export const nameRoute = r => (r.used.length ? 'With the ' + r.used.map(k => HUB_NAME[k]).join(' and the ') : r.again ? 'Another Way on Foot' : 'On Foot');
const via = r => { const l = [...new Set(r.steps.map(w => zone(w.t)))].filter(z => z && z !== zone(r.steps[0].f) && z !== zone(r.steps[r.steps.length - 1].t)); return l.length ? `, by Way of ${esc(l.length > 4 ? [...l.slice(0, 3), '\u2026', l[l.length - 1]].join(', ') : l.join(', '))}` : ''; };
export const lengthOf = r => { const n = r.steps.filter(w => w.kind !== 'inside').length; return `${n} Area${n > 1 ? 's' : ''}`; };
const firsts = l => l.map(id => `<li class="first"><button class="place two" data-go="boss:${FIGHTS[id]}"><span>First: ${esc(label(id))}<small>Then the way is open.</small></span></button></li>`).join('');
function routeList(r, needs, goalSide) {
  let last = null, out = '';
  r.steps.forEach((w, i) => {
    if (w.first.length) out += firsts(w.first);
    if (!w.open) out += `<li class="shut"><p><b>The Way to ${esc(nameOf(w.t))} Is Closed.</b> ${esc(w.why || 'It is not open yet')}.</p>${needs(w.need)}</li>`;
    if (w.kind === 'inside') return;
    if (w.kind === 'crystal' && !countNow(STONE)) out += '<li class="shut soft"><p>This takes a <button class="link" data-go="item:2000">Teleport Stone</button>, and you have none right now.</p></li>';
    const z = zone(w.t), end = i === r.steps.length - 1;
    out += `<li class="${w.kind}"><button class="place two" data-go="area:${bare(w.t)}"><span>${esc(nameOf(w.t))}${z && z !== last ? `<i>${esc(z)}</i>` : ''}<small>${esc(stepText(w))}${end && goalSide ? `. Then go to the ${esc(goalSide)}` : ''}</small></span></button></li>`;
    last = z;
  });
  return `<ol class="route">${out}</ol>`;
}
// the whole answer to "how do I get here?". needs: draws what a requirement still lacks
// show: the button that shows the place on the map, for pages that do not have it at the top
export function wayHtml(a, pos, needs, { folded = false, show = '' } = {}) {
  const w = waysThere(a, pos); if (!w) return '';
  const s = side(a, pos), spot = s ? s === 'middle' ? 'Middle of It' : s : '';
  if (w.there) return `<p>${w.from.sure ? 'You Are Here Already.' : 'You Were Here When the Game Was Closed.'}</p>` + (show ? `<p><button class="btn" data-act="${esc(show)}">Show on Map</button></p>`
    : `<p>Click on the Show on Map Button at the Top of This Panel to Zoom In on ${w.from.sure ? 'Your Current Location' : 'This Place'}.</p>`);
  const mine = trip.a === a && String(trip.pos || '') === String(pos || ''), shown = mine && ahead(w), many = w.open.length + w.shut.length > 1;
  const from = `<p class="from">From ${w.from.sure ? 'Where You Are' : nameOf(w.from.a)}:</p>`;
  const chosen = shown && [...w.open, ...w.shut].some(r => r.key === shown.key);
  const one = (r, k, kind) => { const on = shown && shown.key === r.key; return `<details class="way route-of${on ? ' on' : ''}" ${on || !(folded || chosen || k || kind && w.open.length) ? 'open' : ''}><summary><b>${esc(kind ? lacking(r) : nameRoute(r))}</b><em>${kind ? nameRoute(r) + ', ' : ''}${lengthOf(r)}${via(r)}</em></summary><p><button class="btn ${on ? 'on' : ''}" data-act="${on ? 'route:' : esc(`route:${a}|${pos ? pos.join(',') : ''}|${r.key}`)}">${on ? 'Stop Showing the Way' : many ? 'Show This Way on the Map' : 'Show the Way on the Map'}</button></p>${routeList(r, needs, spot)}</details>`; };
  return (w.open.length ? from + w.open.map((r, k) => one(r, k)).join('') + (w.shut.length ? `<h4>Shorter Way, but Closed</h4>${w.shut.map((r, k) => one(r, k, 1)).join('')}` : '')
    : w.shut.length ? `<p class="bad">You Cannot Get Here Yet. ${w.shut.length > 1 ? 'Any one of these would open a way:' : 'This would open a way:'}</p>` + w.shut.map((r, k) => one(r, k, 1)).join('') : '');
}

// ---------------------------------------------------------------- the way that is shown on the map
export const trip = { a: null, pos: null, title: '', page: null, steps: null }; // page: where the player chose it; steps: the way they chose
export function setTrip(a, pos = null, { title = '', page = null, key = '' } = {}) {
  const w = a && waysThere(a, pos);
  Object.assign(trip, { a, pos, title, page, steps: w && [...w.open, ...w.shut].find(r => r.key === key)?.steps || null });
}
function ahead(w) { // the rest of the chosen way. Somebody who has left it gets the best one from where they are, until they are back on it
  const l = trip.steps, on = w.from.nodes, k = l ? l.findLastIndex(s => on.includes(s.t) || on.includes(bare(s.t))) : -1;
  if (!l || k < 0 && !on.some(n => bare(n) === bare(l[0].f)) || k === l.length - 1) return w.open[0] || w.shut[0] || null;
  const steps = l.slice(k + 1);
  return { steps, key: keyOf(steps), shut: steps.filter(s => !s.open), used: [...new Set(steps.map(s => s.kind).filter(x => HUBS.includes(x)))] };
}
export function nextStep() { // { route, step, there } for the bar above the map
  if (!trip.a || !S.P) return null;
  const w = waysThere(trip.a, trip.pos); if (!w) return null;
  const route = w.there ? null : ahead(w);
  return { there: w.there, route, step: route?.steps.find(x => x.kind !== 'inside') || null, side: side(trip.a, trip.pos) };
}
export const nextText = n => n.there ? `You Are There${n.side ? `. Look in the ${n.side}` : ''}` : !n.step ? 'The Way There Is Closed' : !n.step.open ? `The Way to ${nameOf(n.step.t)} Is Closed. ${n.step.why || lacking(n.route)}`
  : `${n.step.first.length ? `${label(n.step.first[0])}. Then: ` : ''}${upper(stepText(n.step)).replace(/(\. |$)/, `, to ${nameOf(n.step.t)}$1`)}`;
