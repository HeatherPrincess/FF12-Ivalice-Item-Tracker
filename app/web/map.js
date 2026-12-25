// The one big map: every region of Ivalice on a single surface you can drag and zoom.
import { S, had, countNow, openWorld, status, isDone, visited, been, drawnAs, versions, standsFor, met, regionOpen, chestsOf, chestOpened, chestNeed, hoardShown, isRevealed, randomized, setting, onChange, esc } from './store.js';
import { npcTitle, checkTitle, levelOf } from './words.js';
import { showMoogles } from './told.js';
import { inArea, tally, contents } from './treasures.js';
import { trip, nextStep, openWay, stepText } from './travel.js';
import { glintsIn } from './glints.js';
import { TRAIL, stageOf } from './quests.js';
import { cap, upper } from './caps.js';
import { shape, seams, extent, middle, HIDDEN } from './outlines.js';
import { FONT, SHOW, lines, nameBox, nameSize, placeNames, ownPlaces } from './names.js';
import { ownSpot, stamp, change, onEdit } from './edits.js';
import { shift, resettle, markSize } from './apart.js';
import { bend, font, drawLanes, drawSigns, laneAt, laneFrom, laneText, otherEnd, signs, touches } from './lanes.js';

export { SHOW };

const canvas = document.getElementById('map'), ctx = canvas.getContext('2d'), tip = document.getElementById('tip');
const wires = document.createElement('canvas').getContext('2d'); // the lines between the areas, before the areas cover them
const view = { x: 7000, y: 5400, k: 0.12 };
export const show = { gift: true, shop: true, chest: true, foe: true, crystal: true, strahl: true, road: true, people: false }; // what the player wants to see
let dots = [], picked = null, onPick = () => {}, dirty = true, over = null; // over: the dashed line under the mouse
// a room with two versions shows the enemies of only one: the one whose page is open, or else the one that matters now
let asked = null, stood = new Map();
const pick = p => { picked = p; const a = p?.area && S.G.versions[drawnAs(p.area)] ? p.area : null; if (a !== asked) { asked = a; stood = new Map(); resettle(); } dirty = true; };
const version = a => { const base = drawnAs(a); if (!S.G.versions[base]) return a; if (!stood.has(base)) stood.set(base, asked && drawnAs(asked) === base ? asked : standsFor(base)); return stood.get(base); };

// ---------------------------------------------------------------- pictures and room shapes
const pics = new Map();
function pic(src) {
  let p = pics.get(src);
  if (!p) { p = new Image(); p.onload = () => { p.ready = true; dirty = true; }; p.src = 'img/' + src; pics.set(src, p); }
  return p.ready ? p : null;
}
let land = null;
function world() { // the four parts of the world map as one picture that fades out at its edges
  if (land) return land;
  const parts = [0, 1, 2, 3].map(i => pic(`world${i}.png`));
  if (parts.some(p => !p)) return null;
  land = document.createElement('canvas'); land.width = 2048; land.height = 1280;
  const c = land.getContext('2d');
  parts.forEach((p, i) => c.drawImage(p, (i % 2) * 1024, (i >> 1) * 1024, 1024, i > 1 ? 256 : 1024));
  c.globalCompositeOperation = 'destination-out';
  for (const [x, y, w, h, x2, y2] of [[0, 0, 200, 1280, 200, 0], [2048, 0, -200, 1280, 1848, 0], [0, 0, 2048, 160, 0, 160], [0, 1280, 2048, -160, 0, 1120]]) {
    const g = c.createLinearGradient(x, y, x2 || x, y2 || y);
    g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
  }
  return land;
}
function onRoom(e, x, y) { // is this spot of the map inside the outline of the area?
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const on = e.layers.some(l => l.shape && ctx.isPointInPath(shape(l.shape), x - e.x - l.x0 + e.layers[0].x0, y - e.y - l.z0 + e.layers[0].z0, 'evenodd'));
  ctx.restore();
  return on;
}
const APART = 8; // so far apart are two different things at least, in map units
// how the map is coloured; "game" follows the in-game map
const THEMES = {
  game: { room: '#b4ad90', edge: '#5b543e', here: '#d3a35e', hereEdge: '#7a5426', shade: 'rgba(52,36,20,.42)', link: '#6a5f49', road: 'rgba(70,52,32,.6)', name: '#fffaf0', dim: '#e2d6c0', halo: 'rgba(56,42,28,.92)', hollow: '#97876a', box: 'rgba(120,102,74,.35)', way: '#1f6f86', lit: '#ffe9a8' },
  dark: { room: '#a99c7c', edge: '#e3d3a8', here: '#c98f45', hereEdge: '#ffd79a', shade: 'rgba(0,0,0,.5)', link: 'rgba(214,192,150,.75)', road: 'rgba(238,208,140,.5)', name: '#f3e8cd', dim: '#b3a98f', halo: 'rgba(16,13,10,.92)', hollow: '#6f6750', box: 'rgba(150,130,96,.3)', way: '#7fd6ea', lit: '#ffe9a8' },
};
const theme = () => THEMES[setting('map', 'game')] || THEMES.game;
export const TEXT = { small: 1, medium: 1.2, large: 1.45, huge: 1.75 };
const textScale = () => TEXT[setting('text', 'medium')] || TEXT.medium;

// ---------------------------------------------------------------- what stands where
export function buildDots() {
  const { G } = S;
  dots = [];
  const leaving = new Map(); for (const w of G.travel.ways) { const f = w[0].replace('*', ''); leaving.set(f, [...leaving.get(f) || [], w]); }
  // shops, houses and other insides that have no map: one door marker each
  for (const [a, e] of Object.entries(G.areas)) {
    if (e.region != null || !e.doors) continue;
    const useful = e.npcs.some(n => n.shop != null || n.rewards) || e.chests.length || G.travel.ports[a] || G.travel.crystals[a] || G.checks.some(c => c.where?.some(w => w.area === a));
    if (!useful) continue;
    const seen = new Set();
    for (const [b, p] of e.doors) {
      const h = G.areas[b], key = b + Math.round(p[0] / 8) + ',' + Math.round(p[1] / 8);
      if (seen.has(key)) continue;
      seen.add(key);
      const l = h.layers[0], within = (v, n) => Math.max(2, Math.min(n - 2, v)); // some doors lie just past the drawn edge
      dots.push({ kind: 'door', area: b, door: a, p: [h.x + within(p[0] - l.x0, l.w), h.y + within(p[1] - l.z0, l.h)] });
    }
  }
  for (const [a, e] of Object.entries(G.areas)) {
    if (e.region == null) continue;
    const L = e.layers[0], at = p => [e.x + p[0] - L.x0, e.y + p[1] - L.z0];
    const inside = p => e.nomap || e.traced || e.layers.some(l => p[0] >= l.x0 - 3 && p[0] <= l.x0 + l.w + 3 && p[1] >= l.z0 - 3 && p[1] <= l.z0 + l.h + 3);
    let loose = 0;
    const middle = () => { const n = loose++; return [e.x + L.w / 2 + (n % 4 - 1.5) * 12, e.y + L.h / 2 + (n >> 2) * 12]; };
    for (const n of e.npcs) {
      const kind = n.shop != null ? 'shop' : n.rewards ? 'gift' : 'people';
      if (n.pos && !inside(n.pos) || !n.pos && kind === 'people') continue;
      dots.push({ kind, area: a, npc: n, p: n.pos ? at(n.pos) : middle(), about: !n.pos });
    }
    for (const [id, l] of Object.entries(TRAIL)) for (const t of l) if (t[1] === a) dots.push({ kind: 'gift', area: a, check: G.checkById[id], stage: t, p: at(t[2]) });
    for (const c of G.checks) if (!TRAIL[c.id]) for (const w of c.where || []) if (w.area === a && !e.npcs.some(n => n.rewards?.includes(c.id))) for (const p of w.pos ? [w.pos, ...w.more || []] : [null]) dots.push({ kind: 'gift', area: a, check: c, p: p ? at(p) : middle(), about: !p });
    for (const g of glintsIn(a)) for (const p of g.spots) if (inside(p)) dots.push({ kind: 'glint', area: a, glint: g, p: at(p) });
    const { crystals, gates, anchors } = G.travel;
    if (crystals[a]) dots.push({ kind: 'crystal', area: a, gate: !!gates[a], p: at(crystals[a]) });
    if (anchors[a]?.length > 1) dots.push({ kind: 'strahl', area: a, keys: anchors[a][0], p: at(anchors[a].slice(1)) });
    for (const w of leaving.get(a) || []) { // ways that are closed at first, and those that no map of the game shows. What blocks a way often stands somewhere else than at its exit: then only there
      const bar = G.travel.bars?.[`${w[0]}>${w[1]}`], spot = bar ? bar[0] === a && [bar[1], bar[2]] : bar !== 0 && w[3] != null && [w[3], w[4]];
      if (!spot || !inside(spot)) continue;
      const plain = w[2] === 'walk' || w[2] === 'door' || w[2] === 'lift' && !w[6] || w[2] === 'warp' || w[2] === 'inside';
      if ((w[6] || !plain) && !dots.some(d => d.kind === 'road' && d.area === a && (bar ? d.bar : d.way[1] === w[1]) && Math.hypot(d.spot[0] - spot[0], d.spot[1] - spot[1]) < 12)) dots.push({ kind: 'road', area: a, way: w, plain, bar: !!bar, spot, p: at(spot) });
    }
    const marks = new Set(); // enemies that have a mark of their own
    for (const c of G.checks) if (c.lair?.areas.includes(a)) {
      const u = e.foes.flatMap(f => f.units).find(u => u.first === c.hunt), s = u?.spots.find(inside);
      if (s) marks.add(u);
      dots.push({ kind: 'mark', area: a, check: c, p: s ? at(s) : middle(), about: !s });
    }
    e.chests.forEach((c, i) => { if (inside(c.pos)) dots.push({ kind: 'chest', area: a, i, p: at(c.pos) }); });
    for (const kind of ['way', 'stone']) if (e[kind]) dots.push({ kind, area: a, p: [e.x + L.w / 2, e.y + L.h / 2] }); // in the Great Crystal
    const packs = [];
    for (const f of e.foes) for (const u of f.units) if (!marks.has(u)) for (const s of u.spots) {
      if (!inside(s)) continue;
      const q = packs.find(o => o.name === u.name && Math.hypot(o.s[0] - s[0], o.s[1] - s[1]) < 42);
      if (!q) packs.push({ s, name: u.name, units: [u], instead: u.swap ? [...new Set(f.units.filter(x => !x.swap).map(x => x.name))] : null });
      else if (!q.units.some(x => x.u === u.u && x.lv === u.lv && x.r === u.r)) q.units.push(u);
    }
    // two different things in the same place could not be told apart or clicked: the later one moves a little to the side
    const taken = dots.filter(d => drawnAs(d.area) === drawnAs(a) && (d.kind !== 'foe' || d.area === a)).map(d => d.p);
    const free = p => taken.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) >= APART), drawn = p => !e.layers.some(l => l.shape) || onRoom(e, ...p);
    for (const o of packs.sort((x, y) => !!x.instead - !!y.instead)) {
      let p = at(o.s);
      if (!free(p)) {
        const round = [1.2, 1.8, 2.6].flatMap(r => Array.from({ length: 12 }, (_, i) => [p[0] + Math.cos(i * Math.PI / 6) * r * APART, p[1] + Math.sin(i * Math.PI / 6) * r * APART])).filter(free);
        p = round.find(drawn) || round[0] || p;
      }
      taken.push(p);
      dots.push({ kind: 'foe', area: a, units: o.units, p, first: at(o.s), instead: o.instead });
    }
  }
  const same = (d, o) => d !== o && d.kind === o.kind && d.area !== o.area && drawnAs(d.area) === drawnAs(o.area) && !['foe', 'chest'].includes(d.kind) && d.check === o.check && d.npc?.shop === o.npc?.shop && (!d.way || drawnAs(d.way[1]) === drawnAs(o.way[1])) && Math.hypot(d.p[0] - o.p[0], d.p[1] - o.p[1]) < 12;
  const later = d => G.travel.same[drawnAs(d.area)] === d.area; // what both versions of a room have is shown once
  dots = dots.filter((d, i) => !S.G.versions[drawnAs(d.area)] || !dots.some((o, j) => same(d, o) && (later(o) || !later(d) && j < i)));
  const keys = new Set();
  for (const d of dots) { // known by where the game has it, for the places the player gives them in Edit Mode
    const e = G.areas[d.area], p = d.first || d.p; let key = `icon:${d.kind}:${d.area}:${Math.round(p[0] - e.x)},${Math.round(p[1] - e.y)}`;
    while (keys.has(key)) key += '+'; keys.add(d.key = key);
  }
  for (const d of dots) {
    d.region = G.areas[d.area].region;
    const e = G.areas[d.area]; if (d.about || !e.layers?.some(l => l.shape)) continue;
    if (['gift', 'chest', 'glint', 'foe', 'mark'].includes(d.kind)) ashore(e, d);
  }
  for (const d of dots) { d.auto = d.p; putBack(d); }
  spread(); names.own = '';
}
function putBack(d) { // where the player wants it, or where the game has it
  const e = S.G.areas[d.area], own = ownSpot(d.key); d.own = !!own; d.p = own ? [e.x + own[0], e.y + own[1]] : d.auto;
  d.hidden = !d.about && !e.traced && !['people', 'road'].includes(d.kind) && !!e.layers?.some(l => l.shape) && !onRoom(e, ...d.p) && !Array.from({ length: 12 }, (_, i) => [d.p[0] + 11 * Math.cos(i * Math.PI / 6), d.p[1] + 11 * Math.sin(i * Math.PI / 6)]).some(p => onRoom(e, ...p)); // in a room that the game's own map does not show
}
function ashore(e, d) { // what lies just outside of the drawn area moves to the part it belongs to
  if (onRoom(e, ...d.p)) return;
  for (let r = 1.5; r < 12; r += 1.5) for (let i = 0; i < 16; i++) {
    const x = Math.cos(i * Math.PI / 8), y = Math.sin(i * Math.PI / 8), at = q => [d.p[0] + x * q, d.p[1] + y * q];
    if (onRoom(e, ...at(r))) { d.p = onRoom(e, ...at(r + 3)) ? at(r + 3) : at(r); return; }
  }
}
// Zoomed out, only some of the enemies and treasures of an area are drawn, so they never pile up. Each one gets its distance to
// the ones that come before it: the first few lie far apart, the later ones fill the gaps as you zoom in.
function spread() {
  const groups = new Map();
  for (const d of dots) if (d.kind === 'foe' || d.kind === 'chest') { const k = d.kind + (d.kind === 'foe' ? d.area : drawnAs(d.area)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); }
  for (const g of groups.values()) {
    for (const d of g) d.gap = Infinity;
    let last = g[0];
    for (const left = new Set(g.slice(1)); left.size;) {
      let far = null;
      for (const d of left) { d.gap = Math.min(d.gap, Math.hypot(d.p[0] - last.p[0], d.p[1] - last.p[1])); if (!far || d.gap > far.gap) far = d; }
      left.delete(far);
      last = far;
    }
  }
}

const elsewhere = d => { const now = d.stage && !isDone(d.check) && stageOf(d.check.id, S.live.data); return !!now && now !== d.stage; }; // somebody who has moved on
const giftsAt = d => d.check ? [d.check] : d.npc?.rewards ? d.npc.rewards.map(r => S.G.checkById[r]).filter(c => c && !c.absent) : [];
export const giftsInside = a => S.G.checks.filter(c => c.where?.some(w => w.area === a));
const isMoogle = d => (d.kind === 'people' ? d.npc.hints : d.kind === 'door' && S.G.moogles.includes(d.door)) && showMoogles();
function look(d) { // how a dot is drawn right now
  if (d.kind === 'chest') return chestOpened(d.area, chestsOf(d.area)[d.i]) ? 'opened' : 'chest';
  if (d.kind === 'shop') return met(d.npc.shop) ? 'shop' : 'shop?';
  if (d.kind === 'foe') return visited(d.area) ? 'foe' : 'foe?';
  if (isMoogle(d)) return 'moogle';
  if (d.kind === 'crystal') return !d.gate ? 'crystal' : had(S.G.travel.gates[d.area]) ? 'gate' : 'gate?'; // the second: not touched yet
  if (d.kind === 'strahl') return countNow('2118') >= d.keys || !openWorld() ? 'strahl' : 'strahl?';
  if (d.kind === 'road') return openWay(d.way) === false ? 'closed' : 'pass';
  if (d.kind === 'glint') return d.glint.done() ? 'spent' : 'glint';
  if (['people', 'way', 'stone'].includes(d.kind)) return d.kind;
  if (d.kind === 'mark') return { open: 'mark', locked: 'mark?', done: 'spent' }[status(d.check)];
  const g = d.kind === 'door' ? giftsInside(d.door) : giftsAt(d), st = g.map(status);
  if (d.kind === 'door') {
    const shop = S.G.areas[d.door].npcs.find(n => n.shop != null);
    if (st.includes('open')) return 'gift';
    if (shop) return met(shop.shop) ? 'shop' : 'shop?';
    return st.includes('locked') ? 'locked' : 'spent';
  }
  return st.includes('open') ? 'gift' : st.includes('locked') ? 'locked' : 'spent';
}
// zoom at which each kind appears
const FROM = { gift: SHOW, mark: SHOW, door: SHOW, shop: SHOW, chest: SHOW, foe: SHOW, people: .9, crystal: SHOW, strahl: SHOW, road: SHOW, glint: SHOW };
const GROUP = { mark: 'gift', glint: 'chest' }; // which button turns a kind on and off
const present = d => d.kind !== 'foe' && d.kind !== 'people' || version(d.area) === d.area;
const wanted = (d, k = view.k) => isMoogle(d) && present(d) || d.kind === 'way' || d.kind === 'stone' ? k > SHOW : k > FROM[d.kind] && !(d.gap * k < 15) && (d.kind === 'door' ? show.gift || show.shop : show[GROUP[d.kind] || d.kind]) && !(d.kind === 'road' && d.plain && openWay(d.way) !== false) && !elsewhere(d) && present(d);

const shown = (region, k) => dots.filter(d => d.region === region && wanted(d, Math.max(k, SHOW * 1.01)));
const spot = d => { if (d.own) return d.p; const s = shift(d, view.k, shown); return s ? [d.p[0] + s[0] / view.k, d.p[1] + s[1] / view.k] : d.p; }; // where a mark is drawn right now

export const markKnown = d => visited(d.area) || isDone(d.check) || isRevealed('mark:' + d.check.id);
export function dotText(d) {
  if (d.kind === 'chest') { const c = chestsOf(d.area)[d.i]; return [hoardShown(d.area) ? contents(c) : 'Treasure', chestOpened(d.area, c) ? 'opened' : c.flag === 255 && !randomized() ? 'comes back later' : 'not opened yet']; }
  if (d.kind === 'foe') return visited(d.area) ? [[...new Set(d.units.map(u => u.name))].join(' / ') + `, Level ${levelOf(d.units)}`, d.instead ? `sometimes appears instead of ${d.instead.join(' or ')}` : 'enemy'] : ['Unknown Enemy', 'visit this area to learn its name'];
  if (d.kind === 'mark') return [markKnown(d) ? `Hunt Mark: ${d.check.hunt}` : 'Hunt Mark', isDone(d.check) ? 'Hunt finished' : status(d.check) === 'open' ? 'you can take this Hunt' : 'Hunt not open yet'];
  if (d.kind === 'crystal') return d.gate ? ['Orange Crystal', had(S.G.travel.gates[d.area]) ? 'saves, and Teleports you with a Teleport Stone' : 'not touched yet. Touch it once to be able to Teleport here'] : ['Save Crystal', 'saves and heals'];
  if (d.kind === 'strahl') return ['Strahl Anchor', !openWorld() ? 'the Strahl lands here' : look(d) === 'strahl' ? 'flies you to every other Anchor within reach' : `works with ${d.keys} Systems Access Key${d.keys > 1 ? 's' : ''}, you have ${countNow('2118')}`];
  if (d.kind === 'road' && d.way[2] === 'inside') return ['One Part of This Area Is Closed Off', d.way[7] || 'not open yet'];
  if (d.kind === 'road') { const to = S.G.areas[d.way[1].replace('*', '')], shut = openWay(d.way) === false; return [shut ? `The Way to ${to.name} Is Closed` : `Way to ${to.name}`, shut ? d.way[7] || 'not open yet' : stepText({ f: d.way[0], t: d.way[1], kind: d.way[2], at: null, words: d.way[5] || '' })]; }
  if (d.kind === 'glint') return [d.glint.name, d.glint.done() ? 'nothing left to get' : 'something to pick up'];
  if (d.kind === 'way') { const e = S.G.areas[S.G.areas[d.area].way]; return ['Waystone', `leads to ${e.name} (${e.level || S.G.regions[e.home].name})`]; }
  if (d.kind === 'stone') return ['Gate Stone', 'opens ' + S.G.areas[d.area].stone.opens.map(([a, side]) => `the gate in the ${cap(side.replace('-', '- ')).replace('- ', '-')} of ${S.G.areas[a].name}`).join(' and ')];
  if (d.kind === 'door') { const e = S.G.areas[d.door]; return [e.name || 'Inside', isMoogle(d) ? 'a Moogle with Hints is inside' : 'go inside']; }
  if (d.kind === 'shop') return met(d.npc.shop) ? [npcTitle(d.npc, d.area), 'merchant'] : ['Undiscovered Merchant', 'talk to them to see their stock'];
  if (isMoogle(d)) return ['Moogle With Hints', 'tells you the Hints you have earned'];
  const g = giftsAt(d);
  if (d.kind === 'gift') return [d.npc ? npcTitle(d.npc, d.area) : checkTitle(g[0]), g.every(isDone) ? 'nothing left to get' : 'can give you something'];
  return [npcTitle(d.npc, d.area), ''];
}

// ---------------------------------------------------------------- drawing
// a chest like on the map of the Open World Randomizer
const picture = body => { const p = new Image(); p.onload = () => { dirty = true; }; p.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24">${body}</svg>`); return p; };
const CHEST = picture('<rect x="1" y="1" width="22" height="22" rx="3.5" fill="#24382b" stroke="#8fd3a0" stroke-width="1.6"/><path d="M4.5 10.5 7 6h10l2.5 4.5V18h-15z" fill="#f1e6c4" stroke="#1b1510" stroke-width="1.3" stroke-linejoin="round"/><path d="M4.5 10.7h15" stroke="#1b1510" stroke-width="1.3"/><rect x="10.3" y="9.2" width="3.4" height="4" rx=".6" fill="#c8963c" stroke="#1b1510"/>');
const OPENED = picture('<rect x="1" y="1" width="22" height="22" rx="3.5" fill="#24382b" fill-opacity=".55" stroke="#1b1510" stroke-opacity=".6" stroke-width="1.6"/><path d="m6 12.5 4 4.3 8-9.3" fill="none" stroke="#b9dcc4" stroke-width="2.6"/>');
const COLOR = { gift: '#ffd76a', locked: '#8d8468', shop: '#7fd6c2', 'shop?': '#b9c8c4', chest: '#e9b25a', foe: '#e0604c', 'foe?': '#a8584c', people: '#cfd6d2', moogle: '#f7f1e6', mark: '#ff7a5c', 'mark?': '#95604f', spent: '#6b6450', way: '#5fc8e0', stone: '#d2574a', crystal: '#6fb4ff', gate: '#ff8a14', 'gate?': '#ff8a14', strahl: '#f2f4f7', 'strahl?': '#9aa3a8', pass: '#8fd7a8', closed: '#cf4436', glint: '#fff2a6' };
function sign(kind, x, y, r) { // crystals, anchors, ways and glints
  const q = r * 1.25, line = (...p) => { ctx.beginPath(); p.forEach(([a, b], i) => i ? ctx.lineTo(x + a * q, y + b * q) : ctx.moveTo(x + a * q, y + b * q)); };
  ctx.lineJoin = 'round'; ctx.strokeStyle = '#1b1510'; ctx.lineWidth = Math.max(1, r / 4); ctx.fillStyle = COLOR[kind];
  if (kind === 'crystal' || kind.startsWith('gate')) {
    line([0, -1.35], [.75, -.45], [.75, .45], [0, 1.35], [-.75, .45], [-.75, -.45]); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(.8, r / 6); if (kind !== 'gate?') { line([0, -1], [.2, -.3], [.2, .3], [0, 1]); ctx.stroke(); }
    else { ctx.fillStyle = '#1b1510'; ctx.beginPath(); ctx.arc(x, y, q * .3, 0, 7); ctx.fill(); } // a dark heart: not touched yet
  } else if (kind === 'glint') {
    ctx.beginPath(); for (let i = 0; i < 8; i++) { const l = i % 2 ? .28 : 1.25, t = i * Math.PI / 4; ctx.lineTo(x + q * l * Math.cos(t), y + q * l * Math.sin(t)); } ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = kind.startsWith('strahl') ? '#2b4a63' : kind === 'closed' ? COLOR.closed : '#23412f'; ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fill(); ctx.stroke();
    ctx.lineCap = 'round'; ctx.strokeStyle = kind === 'closed' ? '#fff' : COLOR[kind]; ctx.lineWidth = Math.max(1.2, r / 3.2);
    if (kind === 'closed') { line([-.5, 0], [.5, 0]); ctx.stroke(); }
    else if (kind === 'pass') { line([-.45, -.45], [0, 0], [-.45, .45]); ctx.stroke(); line([.1, -.45], [.55, 0], [.1, .45]); ctx.stroke(); }
    else { line([0, -.3], [0, .65]); ctx.stroke(); line([-.33, -.12], [.33, -.12]); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y - q * .48, q * .17, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y + q * .1, q * .55, .35, Math.PI - .35); ctx.stroke(); }
    ctx.lineCap = 'butt';
  }
}
function mark(kind, x, y, r) {
  if (['crystal', 'gate', 'gate?', 'strahl', 'strahl?', 'pass', 'closed', 'glint'].includes(kind)) return sign(kind, x, y, r);
  if (kind === 'chest' || kind === 'opened') {
    const p = kind === 'chest' ? CHEST : OPENED, q = kind === 'chest' ? r * 1.3 : r;
    if (r > 4.5 && p.complete && p.naturalWidth) return void ctx.drawImage(p, x - q, y - q, q * 2, q * 2);
    if (kind === 'opened') { kind = 'spent'; r *= .7; } // too small for a picture
  }
  ctx.fillStyle = COLOR[kind];
  ctx.strokeStyle = '#1b1510';
  ctx.lineWidth = Math.max(1, r / 4);
  ctx.beginPath();
  if (kind === 'chest' || kind === 'spent') { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); }
  else if (kind === 'gift' || kind === 'locked' || kind.startsWith('mark')) { for (let i = 0; i < 8; i++) { const q = i % 2 ? r * .5 : r * 1.25, t = i * Math.PI / 4 - Math.PI / 2; ctx.lineTo(x + q * Math.cos(t), y + q * Math.sin(t)); } ctx.closePath(); }
  else if (kind === 'way' || kind === 'stone') { for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; ctx.lineTo(x + r * 1.2 * Math.cos(t), y + r * 1.2 * Math.sin(t)); } ctx.closePath(); }
  else if (kind.startsWith('foe')) { ctx.moveTo(x, y + r); ctx.lineTo(x - r, y - r * .75); ctx.lineTo(x + r, y - r * .75); ctx.closePath(); }
  else ctx.arc(x, y, kind === 'people' ? r * .6 : r, 0, 7);
  ctx.fill();
  ctx.stroke();
  if (kind === 'moogle') { ctx.fillStyle = '#e4688c'; ctx.beginPath(); ctx.arc(x + r * .75, y - r * 1.15, r * .55, 0, 7); ctx.fill(); ctx.stroke(); } // the pompom
  if (kind.startsWith('shop') && r > 5) {
    ctx.fillStyle = '#14201f'; ctx.font = `700 ${r * 1.5}px Candara, "Segoe UI", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(kind === 'shop' ? 'G' : '?', x, y + r * .08);
  }
}
function text(lines, x, y, size, color, bold) {
  ctx.font = `${bold ? 700 : 600} ${size}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = theme().halo; ctx.lineWidth = Math.max(3.5, size / 4); ctx.fillStyle = color;
  lines.forEach((s, i) => { const q = y + (i - (lines.length - 1) / 2) * size * 1.08; ctx.strokeText(s, x, q); ctx.fillText(s, x, q); });
}

let names = { scale: '', own: '', list: [] };
function arrangeNames(f) {
  const scale = f + stamp('texts'); if (names.scale !== scale) names = { scale, own: '', list: placeNames(f, dots) };
  const own = stamp('spots') + '.'; if (names.own === own) return;
  names.own = own; ownPlaces(names.list, f, ownSpot); for (const d of dots) if (d.key) putBack(d); resettle();
}
function draw() {
  const r = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, k = view.k, C = theme(), f = textScale();
  if (!w) return;
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
  ctx.setTransform(r, 0, 0, r, 0, 0);
  arrangeNames(f);
  const X = x => (x - view.x) * k + w / 2, Y = y => (y - view.y) * k + h / 2;
  const on = (x, y, ww, hh) => X(x + ww) > -40 && X(x) < w + 40 && Y(y + hh) > -40 && Y(y) < h + 40;
  const { G } = S, U = 1024 * G.world.scale, paper = C === THEMES.game;
  ctx.fillStyle = paper ? '#a58d6d' : '#26302f'; ctx.fillRect(0, 0, w, h);
  if (paper) { const p = pic('parchment.png'); if (p) { ctx.globalAlpha = .8; const q = Math.max(w / 1024, h / 640); ctx.drawImage(p, 0, 0, Math.min(p.width, 1024), Math.min(p.height, 640), 0, 0, 1024 * q, 640 * q); } }
  ctx.globalAlpha = paper ? Math.max(0, Math.min(.6, .66 - k * 1.1)) : Math.max(.16, Math.min(1, .55 - (k - .12) * .8));
  const land = ctx.globalAlpha > 0 && world();
  if (land) { if (paper) ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(land, X(0), Y(0), 2 * U * k, 1.25 * U * k); }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  if (!paper) { ctx.fillStyle = 'rgba(20,24,22,.5)'; ctx.fillRect(0, 0, w, h); }

  if (wires.canvas.width !== canvas.width || wires.canvas.height !== canvas.height) { wires.canvas.width = canvas.width; wires.canvas.height = canvas.height; }
  wires.setTransform(r, 0, 0, r, 0, 0); wires.clearRect(0, 0, w, h);
  const lit = q => q === over || touches(q, picked);
  drawLanes(wires, X, Y, k, C, lit);

  const here = S.live.data && Object.values(G.areas).find(a => a.mid === S.live.data.area);
  const hereId = here && drawnAs(placeOf(here.id)?.area), chosenId = picked?.area && drawnAs(picked.area);
  const rooms = [];
  for (const reg of G.regions) {
    const [bx, by, bw, bh] = reg.box;
    if (!on(bx, by - 60, bw, bh + 60)) continue;
    const open = regionOpen(reg);
    if (picked?.region === reg.id && !picked.area) { ctx.strokeStyle = C.halo; ctx.globalAlpha = .5; ctx.lineWidth = 1.5; ctx.strokeRect(X(bx - 25), Y(by - 25), (bw + 50) * k, (bh + 50) * k); }
    wires.globalAlpha = open ? 1 : reg.ways ? .85 : .5; wires.strokeStyle = C.link; wires.lineWidth = Math.max(1.5, (reg.ways ? 5 : 3) * k);
    for (const [, , x1, y1, x2, y2, ...c] of reg.links) { wires.beginPath(); wires.moveTo(X(x1), Y(y1)); if (c.length) wires.bezierCurveTo(X(c[0]), Y(c[1]), X(c[2]), Y(c[3]), X(x2), Y(y2)); else wires.lineTo(X(x2), Y(y2)); wires.stroke(); }
    if (reg.ways) { // the Great Crystal: waystones from room to room
      wires.strokeStyle = C.way; wires.lineWidth = Math.max(1.6, 2.6 * k); wires.setLineDash([4, 6]);
      for (const [x1, y1, x2, y2] of reg.ways) { wires.beginPath(); wires.moveTo(X(x1), Y(y1)); wires.lineTo(X(x2), Y(y2)); wires.stroke(); }
      wires.setLineDash([]);
    }
    wires.globalAlpha = ctx.globalAlpha = 1;
    for (const a of reg.rooms) { const e = G.areas[a]; if (on(e.x, e.y, e.layers[0].w, e.layers[0].h)) rooms.push([a, e, open]); }
  }
  wires.globalCompositeOperation = 'destination-out'; // the areas are not quite solid: no line may shine through them
  for (const [, e] of rooms) for (const l of e.layers) {
    const x = X(e.x + l.x0 - e.layers[0].x0), y = Y(e.y + l.z0 - e.layers[0].z0);
    if (l.shape) { wires.save(); wires.translate(x, y); wires.scale(k, k); wires.fill(shape(l.shape), 'evenodd'); wires.restore(); } else wires.fillRect(x, y, l.w * k, l.h * k);
  }
  wires.globalCompositeOperation = 'source-over';
  ctx.drawImage(wires.canvas, 0, 0, w, h);
  if (k > SHOW) for (const a of new Set(dots.filter(d => d.hidden && present(d)).map(d => d.area))) { // rooms that the game's own map does not show: at least the spots one knows of
    const e = G.areas[a]; if (!on(e.x, e.y, e.layers[0].w, e.layers[0].h)) continue;
    const l = dots.filter(d => d.hidden && d.area === a && present(d)), ring = grow => { ctx.beginPath(); for (const d of l) { ctx.moveTo(X(d.p[0]) + (HIDDEN * k + grow), Y(d.p[1])); ctx.arc(X(d.p[0]), Y(d.p[1]), HIDDEN * k + grow, 0, 7); } };
    ctx.globalAlpha = regionOpen(G.regions[e.region]) ? .75 : .4;
    ring(1.2); ctx.fillStyle = C.edge; ctx.fill(); ring(0); ctx.fillStyle = C.hollow; ctx.fill(); // the rim first, so that spots next to each other become one
    ctx.globalAlpha = 1;
  }
  rooms.sort((p, q) => (p[0] === chosenId) - (q[0] === chosenId) || (p[0] === hereId) - (q[0] === hereId)); // the chosen one on top
  for (const [a, e, open] of rooms) {
    const at = a === hereId, chosen = chosenId === a, L0 = e.layers[0];
    ctx.globalAlpha = at || chosen ? 1 : open ? (been(a) ? 1 : .82) : .45;
    for (const l of e.layers) {
      const x = X(e.x + l.x0 - L0.x0), y = Y(e.y + l.z0 - L0.z0);
      if (!l.shape) { // no in-game map
        ctx.setLineDash([5, 4]); ctx.fillStyle = C.box; ctx.strokeStyle = chosen ? '#fff3c4' : at ? C.hereEdge : C.edge; ctx.lineWidth = chosen ? 2.5 : 1.2;
        ctx.fillRect(x, y, l.w * k, l.h * k); ctx.strokeRect(x, y, l.w * k, l.h * k); ctx.setLineDash([]); continue;
      }
      const p = shape(l.shape);
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineJoin = 'round';
      if (k > SHOW) { ctx.save(); ctx.translate(1.2 / k, 2.2 / k); ctx.strokeStyle = C.shade; ctx.lineWidth = Math.max(3, 1.5 * k) / k; ctx.stroke(p); ctx.restore(); }
      if (chosen) { ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 7 / k; ctx.stroke(p); }
      ctx.fillStyle = at ? C.here : C.room; ctx.fill(p, 'evenodd');
      if (k > .1) { ctx.strokeStyle = at ? C.hereEdge : C.edge; ctx.lineWidth = Math.max(.9, Math.min(2.4, .5 + k)) / k; ctx.stroke(p); }
      if (k > .1) for (const s of seams(l.shape)) { const wide = Math.min(3.2, 7 - s.gap * k); if (wide > 0) { ctx.beginPath(); s.line.forEach(q => ctx.lineTo(...q)); ctx.strokeStyle = at ? C.hereEdge : C.edge; ctx.lineWidth = wide / k; ctx.stroke(); } } // gone as soon as one sees the gap itself
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  if (k > .2) for (const reg of G.regions) if (reg.bars) { // gates across a way
    ctx.strokeStyle = COLOR.stone; ctx.lineWidth = Math.max(2, 4 * k);
    for (const [x1, y1, x2, y2] of reg.bars) { ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); ctx.stroke(); }
  }
  drawTrip(X, Y, k);
  // dots
  if (k > SHOW) {
    const size = markSize(k), order = ['way', 'stone', 'people', 'foe', 'chest', 'glint', 'road', 'door', 'crystal', 'strahl', 'shop', 'mark', 'gift'];
    for (const kind of order) for (const d of dots) {
      if (d.kind !== kind || !wanted(d)) continue;
      if (!on(d.p[0], d.p[1], 0, 0)) continue;
      const p = spot(d), x = X(p[0]), y = Y(p[1]);
      ctx.globalAlpha = (regionOpen(G.regions[d.region]) || kind === 'road' || kind === 'crystal' || kind === 'strahl') && (kind !== 'chest' || chestNeed(d.area, chestsOf(d.area)[d.i])) ? 1 : .5;
      const how = look(d);
      mark(how, x, y, how === 'spent' ? size * .7 : size);
      if (picked?.dot === d) { ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, size + 6, 0, 7); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    if (show.chest && k > .9) { // what is in them, as far as there is room
      const s = 12.5 * f, taken = [];
      for (const d of dots) {
        if (d.kind !== 'chest' || !wanted(d) || !on(d.p[0] - 60, d.p[1] - 20, 120, 40) || !hoardShown(d.area)) continue;
        const c = chestsOf(d.area)[d.i]; if (chestOpened(d.area, c)) continue;
        const l = lines(contents(c)), p = spot(d), x = X(p[0]), y = Y(p[1]) + size * 1.4 + l.length * s * .55;
        ctx.font = `600 ${s}px ${FONT}`; const w2 = Math.max(...l.map(t => ctx.measureText(t).width)) / 2 + 3, h2 = l.length * s * .56;
        if (taken.some(q => Math.abs(q[0] - x) < q[2] + w2 && Math.abs(q[1] - y) < q[3] + h2)) continue;
        taken.push([x, y, w2, h2]);
        text(l, x, y, s, '#bfeccb');
      }
    }
  } else if (show.gift) for (const reg of G.regions) { // how much there is to do in each region
    const [bx, by, bw, bh] = reg.box, n = reg.checks.filter(c => status(c) === 'open').length;
    if (!n || !on(bx, by, bw, bh)) continue;
    const x = X(bx + bw / 2), y = Y(by + bh / 2), q = 10 * Math.min(1.4, f);
    ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fillStyle = '#ffd76a'; ctx.fill(); ctx.strokeStyle = '#1b1510'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#1b1510'; ctx.font = `700 ${q * 1.15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n, x, y + 1);
  }
  drawSigns(ctx, signsNow(k, f), x => x - view.x * k + w / 2, y => y - view.y * k + h / 2, f, C, lit);
  // names on top
  for (const faint of [true, false]) for (const n of names.list) { // those that have no room at this zoom stand faintly below the others: there is something to zoom in on
    if (n.to <= k || (n.from > k && n.key !== sel) !== faint || faint && !hinted(n, k)) continue;
    const size = nameSize(n, k, f), b = nameBox(n, k, f), x = b[0] - view.x * k + w / 2, y = b[1] - view.y * k + h / 2;
    if (x < -200 || x > w + 200 || y < -40 || y > h + 40) continue;
    const mine = n.area ? n.area === chosenId : n.region === picked?.region && !picked.area && !n.label;
    ctx.globalAlpha = faint ? .4 : 1;
    text(n.lines, x, n.sub ? y - 8 * f : y, size, mine ? '#ffe08a' : regionOpen(G.regions[n.region]) ? C.name : C.dim, !n.area);
    if (n.sub) { ctx.font = font(f); ctx.lineWidth = 3.5; ctx.fillStyle = C.dim; const q = y + b[3] - 9 * f; ctx.strokeText(n.sub, x, q); ctx.fillText(n.sub, x, q); }
  }
  ctx.globalAlpha = 1;
  if (edit) drawEdit(X, Y, k, f);
}
const hinted = (n, k) => k > SHOW ? !!n.area : n.to <= SHOW; // which names are worth a faint one: those of the areas once a region has opened up, before that only those of the regions
const signsNow = (k = view.k, f = textScale()) => signs(k, f, `${stamp('texts')} ${stamp('spots')} ${names.list.length}`, {
  names: k => names.list.filter(n => n.from <= k && k < n.to).map(n => nameBox(n, k, f)),
  marks: l => dots.filter(d => l.includes(d.region) && d.kind !== 'people').map(d => d.p),
  ground: (x, y) => S.G.regions.some(r => x > r.box[0] - 5 && y > r.box[1] - 5 && x < r.box[0] + r.box[2] + 5 && y < r.box[1] + r.box[3] + 5 && r.rooms.some(a => { const e = S.G.areas[a], l = e.layers[0]; return x > e.x - 3 && y > e.y - 3 && x < e.x + l.w + 3 && y < e.y + l.h + 3 && onRoom(e, x, y); })),
});
// the way to the place the player wants to go to: a bright line from door to door, thinner dashes where the Strahl, a crystal or a ferry jumps
function drawTrip(X, Y, k) {
  const n = trip.a && nextStep(), r = n?.route; if (!r) return;
  const { G } = S, plain = a => a.replace('*', '');
  const spot = (a, p) => { const e = G.areas[plain(a)]; if (e.region == null) return placeOf(plain(a))?.p; const L = e.layers[0]; return p ? [e.x + p[0] - L.x0, e.y + p[1] - L.z0] : [e.x + L.w / 2, e.y + L.h / 2]; };
  const regionAt = a => { const e = G.areas[plain(a)]; return e.region ?? placeOf(plain(a))?.region; };
  const parts = []; let at = spot(r.steps[0].f, null), here = S.live.data && r.steps[0].f;
  if (!here) at = null;
  for (const w of r.steps) {
    const a = spot(w.f, w.at), b = spot(w.t, w.to), fly = ['crystal', 'strahl', 'ferry'].includes(w.kind), lane = !fly && a && b ? laneFrom([regionAt(w.f), regionAt(w.t)], a, b) : null, jump = fly || w.kind === 'story' && !lane;
    if (at && a) parts.push([at, a, false]);
    if (a && b) parts.push([a, b, jump, lane]);
    at = b;
  }
  const goal = spot(trip.a.startsWith('r') ? r.steps[r.steps.length - 1].t : trip.a, trip.pos); if (at && goal) parts.push([at, goal, false]);
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (const [color, extra] of [['rgba(20,14,8,.85)', 4], ['#ffe27a', 0]]) for (const [a, b, jump, along] of parts) {
    const x1 = X(a[0]), y1 = Y(a[1]), x2 = X(b[0]), y2 = Y(b[1]), wide = Math.max(2.5, Math.min(5, 2 + k * 2));
    ctx.strokeStyle = color; ctx.lineWidth = (jump ? wide * .7 : wide) + extra; ctx.setLineDash(jump ? [2, 9] : []);
    ctx.beginPath(); ctx.moveTo(x1, y1); if (jump) ctx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - Math.min(160, Math.hypot(x2 - x1, y2 - y1) * .18), x2, y2); else bend(ctx, (along || [a, b]).map(p => [X(p[0]), Y(p[1])]), 40 * k); ctx.stroke();
  }
  ctx.setLineDash([]);
  if (goal) { const x = X(goal[0]), y = Y(goal[1]); ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = '#1b1510'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fillStyle = '#7a2a18'; ctx.fill(); }
  ctx.restore();
}
export function goTrip() { // the whole way on one screen
  const r = nextStep()?.route; if (!r) return;
  const l = [r.steps[0].f, ...r.steps.map(w => w.t)].map(a => { const w = placeOf(a.replace('*', '')); return w?.box || w?.p && [...w.p, 1, 1]; }).filter(Boolean);
  const x = Math.min(...l.map(b => b[0])), y = Math.min(...l.map(b => b[1])); pick(null);
  fit([x, y, Math.max(...l.map(b => b[0] + b[2])) - x, Math.max(...l.map(b => b[1] + b[3])) - y], 2.4, 0, true);
}
(function loop() { if (dirty) { dirty = false; if (S.P) draw(); } requestAnimationFrame(loop); })();
export const redraw = () => { resettle(); stood = new Map(); dirty = true; };
export const namesPlaced = () => names.list; // for tests
onChange(redraw);
let refit = null; // the last automatic view, kept while nobody has moved the map since
const windows = document.getElementById('windows'), toRight = () => setting('windowsSide', 'left') === 'right', resized = new ResizeObserver(() => { dirty = true; if (refit && canvas.clientWidth) refit(); });
resized.observe(canvas); resized.observe(windows);
function covered() { // how much of one side the small windows take, unless they are folded or the map is too narrow to make room for them
  const b = windows.getBoundingClientRect(), c = canvas.getBoundingClientRect(), n = toRight() ? c.right - b.left : b.right - c.left;
  return b.height > 110 && canvas.clientWidth > n * 2 ? n : 0;
}
const aside = () => covered() / 2 * (toRight() ? -1 : 1); // so far the middle of the free part is beside the middle of the map, in pixels

// ---------------------------------------------------------------- moving around
let flight = 0, target = null; // target: where the map is going to right now
const halt = () => { flight++; refit = target = null; };
function fly(x, y, k) {
  refit = null; target = { x, y, k };
  const from = { ...view }, t0 = performance.now(), id = ++flight, ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 350;
  const step = now => {
    if (id !== flight) return;
    const t = Math.min(1, (now - t0) / ms), q = 1 - (1 - t) ** 3;
    view.x = from.x + (x - from.x) * q; view.y = from.y + (y - from.y) * q; view.k = from.k * (k / from.k) ** q; dirty = true;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  setTimeout(() => { if (id === flight) { view.x = x; view.y = y; view.k = k; target = null; dirty = true; } }, ms + 60); // also lands when the window is hidden
}
const fit = ([x, y, w, h], max = 3, min = 0, beside = false) => { // leaves room for names and buttons, and beside the small windows
  const at = () => { const left = beside ? covered() : 0, k = Math.max(min, Math.min(max, (canvas.clientWidth - left - (left ? 70 : 130)) / w, (canvas.clientHeight - 150) / h)); return [x + w / 2 - (left && aside()) / k, y + h / 2, k]; };
  fly(...at());
  refit = () => { flight++; target = null; [view.x, view.y, view.k] = at(); };
};
export function goHome() { const b = S.G.regions.map(r => r.box); const x = Math.min(...b.map(q => q[0])), y = Math.min(...b.map(q => q[1])); fit([x, y, Math.max(...b.map(q => q[0] + q[2])) - x, Math.max(...b.map(q => q[1] + q[3])) - y + 450]); } // a little more at the bottom, where the buttons are
export function goRegion(id) { const [x, y, w, h] = S.G.regions[id].box; pick({ region: id }); fit([x, y - 35, w, h + 35], 3, SHOW * 1.02, true); } // with its title
// where an area is on the map: its drawing, its door, or the spot where one goes in; failing that only its region. null: nowhere
export function placeOf(a) {
  const e = S.G.areas[a]; if (!e) return null;
  if (e.region != null) { const { w, h } = e.layers[0]; return { region: e.region, area: a, box: [e.x, e.y, w, h], p: [e.x + w / 2, e.y + h / 2] }; }
  const near = b => b.region === e.home || e.home == null; // a door in another region says little about where it is
  const d = dots.find(q => q.door === a); if (d && near(d)) return { region: d.region, area: d.area, dot: d, p: d.p };
  const [b, q] = e.doors?.[0] || [], o = S.G.areas[b], L = o?.layers[0], within = (v, n) => Math.max(2, Math.min(n - 2, v));
  if (o && near(o)) return { region: o.region, area: b, p: [o.x + within(q[0] - L.x0, L.w), o.y + within(q[1] - L.z0, L.h)] };
  for (const w of S.G.travel.ways) if (w[1] === a) { // the room that leads to it
    const f = S.G.areas[w[0].replace('*', '')]; if (f.region == null || !near(f)) continue;
    const M = f.layers[0]; return { region: f.region, area: f.id, p: w[3] == null ? [f.x + M.w / 2, f.y + M.h / 2] : [f.x + w[3] - M.x0, f.y + w[4] - M.z0] };
  }
  return e.home != null ? { region: e.home } : null;
}
export function goArea(a) {
  const w = placeOf(a); if (!w) return;
  if (w.dot) goDot(w.dot); else if (w.box) { pick({ region: w.region, area: a }); fit(w.box, 3.2, 0, true); }
  else if (w.p) { pick({ region: w.region, area: w.area }); const k = Math.max(view.k, 2); fly(w.p[0] - aside() / k, w.p[1], k); } else goRegion(w.region);
}
export function goBar(a) { const d = dots.find(q => q.kind === 'road' && q.area === a && q.way[2] === 'inside'); if (d) goDot(d); return d; }
export function goDot(d) { pick({ region: d.region, area: d.area, dot: d }); const k = Math.max(view.k, 2); fly(d.p[0] - aside() / k, d.p[1], k); }
export function follow(a) { // the place the player has just entered moves to the middle; how near it is stays the player's choice
  const p = placeOf(a)?.p;
  if (p) fly(p[0] - aside() / view.k, p[1], view.k);
}
// for going back to a page from before: what was chosen, and which part of the map one was looking at
export const where = () => ({ ...(target || view) });
export const chosen = () => picked;
export function goBack(what, at) { pick(what); if (at && Math.hypot(at.x - view.x, at.y - view.y) * view.k + Math.abs(Math.log(at.k / view.k)) * 100 > 2) fly(at.x, at.y, at.k); }
export const findDot = f => dots.find(f);
export const clearPick = () => pick(null);
export const pickHandler = f => { onPick = f; };
export const allDots = () => dots;
export const mapView = view;

function zoomAt(f, cx = canvas.clientWidth / 2, cy = canvas.clientHeight / 2) {
  halt();
  const k = Math.max(.04, Math.min(8, view.k * f)), dx = cx - canvas.clientWidth / 2, dy = cy - canvas.clientHeight / 2;
  view.x += dx / view.k - dx / k; view.y += dy / view.k - dy / k; view.k = k; dirty = true;
}
const nameUnder = (x, y) => nameIn(x, y, false) || nameIn(x, y, true); // a name works like its place, a faint one too
const nameIn = (x, y, faint) => names.list.find(n => {
  if (n.to <= view.k || (n.from > view.k && n.key !== sel) !== faint || faint && !hinted(n, view.k)) return false;
  const [q, z, hw, hh] = nameBox(n, view.k, textScale());
  return Math.abs(x * view.k - q) < hw && Math.abs(y * view.k - z) < hh;
});
const onMap = (cx, cy) => [(cx - canvas.clientWidth / 2) / view.k + view.x, (cy - canvas.clientHeight / 2) / view.k + view.y];
function laneUnder(cx, cy) { const [x, y] = onMap(cx, cy); return edit ? null : laneAt(x * view.k, y * view.k, view.k, signsNow()); }
function hit(cx, cy) {
  const x = (cx - canvas.clientWidth / 2) / view.k + view.x, y = (cy - canvas.clientHeight / 2) / view.k + view.y;
  if (view.k > SHOW) {
    const order = { gift: 0, mark: 0, shop: 0, door: 0, chest: 1, foe: 2, people: 3, way: 1, stone: 1, crystal: 1, strahl: 1, road: 1, glint: 1 };
    let best = null, bd = 14 / view.k;
    for (const d of dots) { if (!wanted(d) || Math.abs(d.p[0] - x) + Math.abs(d.p[1] - y) > 60 / view.k) continue; const p = spot(d), q = Math.hypot(p[0] - x, p[1] - y) + order[d.kind] * 2 / view.k; if (q < bd) { bd = q; best = d; } }
    if (best) return { region: best.region, area: best.area, dot: best };
  }
  const n = nameUnder(x, y);
  if (n) return n.area ? { region: n.region, area: version(n.area) } : { region: n.region };
  for (const r of S.G.regions) {
    const [bx, by, bw, bh] = r.box;
    if (x < bx - 25 || y < by - 70 || x > bx + bw + 25 || y > by + bh + 25) continue;
    if (view.k > SHOW) {
      const boxes = r.rooms.filter(a => { const e = S.G.areas[a], l = e.layers[0]; return x >= e.x && x <= e.x + l.w && y >= e.y && y <= e.y + l.h; });
      const drawn = boxes.find(a => onRoom(S.G.areas[a], x, y));
      if (!drawn) { const lane = laneUnder(cx, cy); if (lane) return { lane }; }
      if (drawn || boxes.length) return { region: r.id, area: version(drawn || boxes.sort((a, b) => S.G.areas[a].layers[0].w * S.G.areas[a].layers[0].h - S.G.areas[b].layers[0].w * S.G.areas[b].layers[0].h)[0]) };
    }
    return { region: r.id };
  }
  const lane = laneUnder(cx, cy); return lane && { lane };
}
let drag = null;
canvas.addEventListener('pointerdown', e => {
  if (e.button) return; halt(); drag = { x: e.offsetX, y: e.offsetY, moved: 0 }; canvas.setPointerCapture(e.pointerId);
  const t = edit && under(e.offsetX, e.offsetY); if (t) { choose(t.key); drag.from = middleOf(t); drag.x0 = e.offsetX; drag.y0 = e.offsetY; tip.hidden = true; }
});
canvas.addEventListener('pointermove', e => {
  if (drag) {
    const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.offsetX; drag.y = e.offsetY;
    if (drag.from) { if (drag.moved > 3) { canvas.style.cursor = 'grabbing'; moveTo(drag.from[0] + e.offsetX - drag.x0, drag.from[1] + e.offsetY - drag.y0, !e.altKey); } return; }
    if (drag.moved > 5) { view.x -= dx / view.k; view.y -= dy / view.k; dirty = true; tip.hidden = true; canvas.style.cursor = 'grabbing'; }
    return;
  }
  const h = hit(e.offsetX, e.offsetY);
  if ((h?.lane || null) !== over) { over = h?.lane || null; dirty = true; }
  canvas.style.cursor = edit && under(e.offsetX, e.offsetY) ? 'move' : h ? 'pointer' : 'grab';
  if (!h) { tip.hidden = true; return; }
  const [a, b, c = ''] = h.lane ? laneText(h.lane, ...onMap(e.offsetX, e.offsetY)) : h.dot ? dotText(h.dot) : h.area ? [S.G.areas[h.area].name, S.G.regions[h.region].name + (S.G.areas[h.area].level ? `, ${S.G.areas[h.area].level}` : '') + (S.G.areas[h.area].nomap ? '. The game has no map of this place.' : S.G.areas[h.area].traced ? '. The game has no map of this place, so you see its real floor.' : '')] : [S.G.regions[h.region].name, ''];
  const gap = h.dot?.hidden ? 'The game\u2019s own map does not show this room.' : '';
  const l = h.dot || h.lane ? [] : (h.area ? [h.area] : S.G.regions[h.region].rooms).flatMap(versions).flatMap(inArea);
  tip.innerHTML = `<b>${esc(a)}</b>${b ? `<br>${esc(upper(b))}` : ''}${gap || c ? `<br><i>${esc(gap || c)}</i>` : ''}${l.length ? `<br><i class="gem"></i> ${tally(l)}` : ''}`;
  tip.hidden = false;
  const z = +getComputedStyle(tip).zoom || 1, q = tip.getBoundingClientRect(); // the text size enlarges the box and its position
  tip.style.left = Math.min(e.offsetX + 16, canvas.clientWidth - q.width - 8) / z + 'px';
  tip.style.top = Math.min(e.offsetY + 16, canvas.clientHeight - q.height - 8) / z + 'px';
});
canvas.addEventListener('pointerup', e => {
  const d = drag; drag = null; canvas.style.cursor = 'grab';
  if (!d || d.from || d.moved > 5) return;
  if (edit) choose('');
  const h = hit(e.offsetX, e.offsetY);
  if (h?.lane) { const a = h.lane.at[otherEnd(h.lane, ...onMap(e.offsetX, e.offsetY))]; over = null; tip.hidden = true; goArea(a); onPick(picked); return; }
  pick(h);
  onPick(h);
  if (h && !h.dot && view.k <= SHOW) goRegion(h.region);
});
canvas.addEventListener('pointerleave', () => { tip.hidden = true; if (over) { over = null; dirty = true; } });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * .0015), e.offsetX, e.offsetY); }, { passive: false });
canvas.addEventListener('keydown', e => {
  const s = 90 / view.k, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
  if (m) { halt(); view.x += m[0]; view.y += m[1]; dirty = true; e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoomAt(1.4); else if (e.key === '-') zoomAt(1 / 1.4);
});
document.getElementById('zin').onclick = () => zoomAt(1.6);
document.getElementById('zout').onclick = () => zoomAt(1 / 1.6);
document.getElementById('home').onclick = () => { clearPick(); onPick(null); goHome(); };

// ---------------------------------------------------------------- Edit Mode: names and icons are moved with the mouse, or pixel by pixel with the arrow keys
let edit = false, sel = '', onChoice = () => {}; // sel: the key of what is chosen
const thing = (key = sel) => key && (key.startsWith('icon:') ? dots.find(d => d.key === key) : names.list.find(n => n.key === key));
const choose = key => { if (sel !== key) { sel = key; dirty = true; } onChoice(); };
export const editMap = on => { edit = on; sel = ''; dirty = true; };
export const choiceHandler = f => { onChoice = f; };
function under(cx, cy) { const h = hit(cx, cy); return h?.dot || nameUnder(...onMap(cx, cy)); }
export const nameAt = (cx, cy) => nameUnder(...onMap(cx, cy))?.text;
const middleOf = t => { if (!t.kind) return nameBox(t, view.k, textScale()); const p = spot(t); return [p[0] * view.k, p[1] * view.k]; }; // in pixels of the whole map
const middleX = (n, y) => { const [bx, by, bw, bh] = boxOf(n); return n.area ? middle(S.G.areas[n.area], y > by + bh / 2 ? 1 : -1) : bx + bw / 2; }; // what a name at this height is centred on
const boxOf = n => n.area ? extent(S.G.areas[n.area]) : S.G.regions[n.region].box;
const short = v => Math.round(v * 100) / 100;
function moveTo(cx, cy, snap) { // the middle of what is chosen goes there
  const t = thing(), k = view.k; if (!t) return;
  if (t.kind) { const e = S.G.areas[t.area]; return change('spots', t.key, [short(cx / k - e.x), short(cy / k - e.y)]); }
  const [, , hw, hh] = nameBox(t, k, textScale()), [bx, by, bw, bh] = boxOf(t), mid = middleX(t, cy / k) * k; if (snap && Math.abs(cx - mid) < 6) cx = mid;
  // which edge of the name keeps its distance to the area when one zooms: the lower one if it stands above it, and so on
  const e = t.area && S.G.areas[t.area], solid = (x, y) => e && e.layers.some(l => l.shape) ? onRoom(e, x, y) : x >= bx && x <= bx + bw && y >= by && y <= by + bh;
  let top = Infinity, low = -Infinity; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 80; j++) { const y = by + bh * j / 80; if (solid((cx + hw * (i / 4 - 1)) / k, y)) { top = Math.min(top, y); low = Math.max(low, y); } }
  let left = Infinity, right = -Infinity; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 80; j++) { const x = bx + bw * j / 80; if (solid(x, (cy + hh * (i / 2 - 1)) / k)) { left = Math.min(left, x); right = Math.max(right, x); } }
  const beside = left === Infinity ? 0 : (cx + hw * .7) / k < left ? -1 : (cx - hw * .7) / k > right ? 1 : 0; // at the same height, next to it
  const ay = beside ? 0 : top < Infinity ? cy / k <= top ? -1 : cy / k >= low ? 1 : 0 : cy / k < by ? -1 : cy / k > by + bh ? 1 : 0, ax = beside ? beside : top < Infinity || Math.abs(cx / k - bx - bw / 2) < bw / 2 ? 0 : cx < mid ? -1 : 1;
  change('spots', t.key, [short((cx - ax * (hw + 3)) / k - t.base[0]), short((cy - ay * (hh + 3)) / k - t.base[1]), ax, ay, short(k)]);
}
export function nudge(dx, dy) { const t = thing(); if (!t) return false; const m = middleOf(t); moveTo(m[0] + dx, m[1] + dy); return true; }
export const letGo = () => choose('');
export const chosenName = () => { const t = thing(); return !t ? '' : titleOfKey(t.key); };
export const chosenKey = () => sel;
export function titleOfKey(key) { // how the list of changes calls it
  const t = thing(key); if (!key.startsWith('icon:')) return `Name: ${t?.text || key.replace(/^\w+:/, '')}`;
  return t ? `Icon: ${dotText(t)[0]}, ${S.G.areas[t.area].name}` : 'Icon: Not in This Game';
}
export function goKey(key) { const t = thing(key); if (!t) return; choose(key); const k = t.kind || t.area ? Math.max(view.k, .8) : key.startsWith('far:') ? Math.min(view.k, SHOW * .9) : SHOW * 1.05, m = t.kind ? t.p : t.at || [t.base[0], t.base[1]]; fly(m[0], m[1], k); }
let later = 0;
onEdit((what, key) => {
  if (what === 'spots') { names.own = stamp('spots') + '.'; if (key.startsWith('icon:')) { const d = thing(key); if (d) putBack(d); resettle(); } else { ownPlaces(names.list, textScale(), ownSpot, key); clearTimeout(later); later = setTimeout(() => { names.own = ''; dirty = true; }, 500); } }
  dirty = true;
});
function drawEdit(X, Y, k, f) { // what is chosen, and for a name the middle of its area
  const t = thing(); if (!t) return;
  ctx.save(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff6d8'; ctx.shadowColor = '#000'; ctx.shadowBlur = 3; ctx.setLineDash([4, 3]);
  const m = middleOf(t), x = m[0] - view.x * k + canvas.clientWidth / 2, y = m[1] - view.y * k + canvas.clientHeight / 2;
  if (t.kind) { ctx.beginPath(); ctx.arc(x, y, markSize(k) + 6, 0, 7); ctx.stroke(); }
  else {
    ctx.strokeRect(x - m[2], y - m[3], m[2] * 2, m[3] * 2);
    const [, by, , bh] = boxOf(t), mid = X(middleX(t, m[1] / k)), even = Math.abs(mid - x) < .6; // a line through the middle: bright once the name stands exactly there
    ctx.globalAlpha = even ? 1 : .45; ctx.strokeStyle = even ? '#ffd76a' : '#fff6d8'; ctx.beginPath(); ctx.moveTo(mid, Math.min(Y(by), y - m[3]) - 8); ctx.lineTo(mid, Math.max(Y(by + bh), y + m[3]) + 8); ctx.stroke();
  }
  ctx.restore();
}
