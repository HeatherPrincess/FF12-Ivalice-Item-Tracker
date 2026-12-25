// Where the names on the map stand. Every name gets one fixed place next to its area. Zoomed out, names that would run into each other
// slide a few pixels apart, and only if that is not enough the less important one hides. Nothing here depends on what is selected or where you look.
import { S } from './store.js';
import { shape, extent, edge, middle, HIDDEN } from './outlines.js';
import { said } from './edits.js';
import { PLACED } from './placed.js';

export const FONT = 'Candara, "Segoe UI", sans-serif';
export const NEAR = 13, STEPS = Array.from({ length: 40 }, (_, i) => .06 * 1.13 ** i); // zoom steps, 0.06 to 7
export const SHOW = STEPS[NEAR]; // about 0.3: from here on regions open up into areas and dots
const regionSize = (k, f) => Math.max(12, Math.min(22, 8 + k * 30)) * f;
export const nameSize = (n, k, f) => n.area ? n.size * Math.max(.86, Math.min(1, .86 + (k - .45) * .28)) : n.size || regionSize(k, f); // the areas' names are a little smaller from afar
const room = (n, k) => n.area ? 3 + 6 * Math.min(1, k / 1.1) : 3; // pixels between a name and its area
export function nameBox(n, k, f) { // [middle x, middle y, half width, half height] in pixels at zoom k
  const b = rest(n, k, f), s = n.slide && slid(n, k); if (s) { b[0] += s[0]; b[1] += s[1]; } return b;
}
function rest(n, k, f) { // its own place, as long as nothing is in the way
  const size = nameSize(n, k, f), hh = n.lines.length * size * .56 + 2 + (n.sub ? 8 * f : 0);
  const hw = Math.max(n.w * size / 2, n.sub ? n.subw * f / 2 : 0) + 5; if (n.at) { const [x, y, ax, ay] = n.at; return [x * k + ax * (hw + 3), y * k + ay * (hh + 3), hw, hh]; } // where the player has put it
  const [y, dy, dx, x, ax] = n.spot; // dy: above or below; dx: beside a region, clear of its number; x: where it is not the middle; ax: beside an area, to the left or right of that x
  return [(x ?? n.x) * k + (dx ? dx * (Math.max(n.half * k, 13) + hw) : ax ? ax * (hw + room(n, k)) : 0), y * k + dy * (hh + room(n, k)), hw, hh];
}
function slid(n, k) { // how far it has moved out of the way at this zoom
  const own = n.at ? n.at[4] : Infinity; if (k >= own) return null; // exactly where the player has put it
  const at = Math.max(0, Math.min(STEPS.length - 1.001, Math.log(k / STEPS[0]) / Math.log(1.13))), i = Math.floor(at), a = n.slide[i], b = STEPS[i + 1] >= own ? null : n.slide[i + 1]; if (!a && !b) return null;
  const t = STEPS[i + 1] > own ? Math.log(k / STEPS[i]) / Math.log(own / STEPS[i]) : at - i;
  return [0, 1].map(j => (a?.[j] || 0) * (1 - t) + (b?.[j] || 0) * t);
}
export function lines(s) { // long names go on two lines
  if (s.includes('\n')) return s.split('\n');
  const cut = s.indexOf(' (');
  if (cut > 0) return [s.slice(0, cut), s.slice(cut + 1)];
  if (s.length < 20) return [s];
  const dash = s.indexOf(' - '); if (dash > 0) return [s.slice(0, dash), s.slice(dash + 3)];
  let best = -1;
  for (let i = 0; i < s.length; i++) if (s[i] === ' ' && Math.abs(i - s.length / 2) < Math.abs(best - s.length / 2)) best = i;
  return best > 0 ? [s.slice(0, best), s.slice(best + 1)] : [s];
}

// ---------------------------------------------------------------- what is where in a region, on a grid
const CELL = 4, ROOM = 90; // map units; so much is looked at around a region
const grids = new Map();
function sums(w, h, value) { // how much there is in any rectangle, in one step
  const t = new Float32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += value[y * w + x]; t[(y + 1) * (w + 1) + x + 1] = t[y * (w + 1) + x + 1] + row; }
  return (x1, y1, x2, y2) => {
    x1 = Math.max(0, Math.min(w, x1)); x2 = Math.max(0, Math.min(w, x2)); y1 = Math.max(0, Math.min(h, y1)); y2 = Math.max(0, Math.min(h, y2));
    return t[y2 * (w + 1) + x2] - t[y1 * (w + 1) + x2] - t[y2 * (w + 1) + x1] + t[y1 * (w + 1) + x1];
  };
}
function grid(r, dots) {
  if (grids.has(r.id)) return grids.get(r.id);
  const { G } = S, [bx, by, bw, bh] = r.box, X = bx - ROOM, Y = by - ROOM, w = Math.ceil((bw + 2 * ROOM) / CELL), h = Math.ceil((bh + 2 * ROOM) / CELL);
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true }), all = new Uint8Array(w * h), own = {};
  for (const a of r.rooms) {
    const e = G.areas[a], L = e.layers[0], spots = dots.filter(d => d.hidden && d.area === a).map(d => d.p); // these stand in rooms that are not drawn: also its ground
    const x1 = Math.min(e.x, ...spots.map(p => p[0] - HIDDEN)), y1 = Math.min(e.y, ...spots.map(p => p[1] - HIDDEN)), left = Math.max(0, Math.floor((x1 - X) / CELL) - 2), top = Math.max(0, Math.floor((y1 - Y) / CELL) - 2);
    const ew = Math.min(w, Math.ceil((Math.max(...e.layers.map(l => e.x + l.x0 - L.x0 + l.w), ...spots.map(p => p[0] + HIDDEN)) - X) / CELL) + 3) - left, eh = Math.min(h, Math.ceil((Math.max(...e.layers.map(l => e.y + l.z0 - L.z0 + l.h), ...spots.map(p => p[1] + HIDDEN)) - Y) / CELL) + 3) - top;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(left, top, ew, eh);
    for (const l of e.layers) {
      c.setTransform(1 / CELL, 0, 0, 1 / CELL, (e.x + l.x0 - L.x0 - X) / CELL, (e.y + l.z0 - L.z0 - Y) / CELL);
      if (l.shape && S.shapes[l.shape]) c.fill(shape(l.shape)); else c.fillRect(0, 0, l.w, l.h);
    }
    c.setTransform(1 / CELL, 0, 0, 1 / CELL, -X / CELL, -Y / CELL); for (const p of spots) { c.beginPath(); c.arc(...p, HIDDEN, 0, 7); c.fill(); }
    const px = c.getImageData(left, top, ew, eh).data, mine = new Uint8Array(ew * eh), high = new Array(ew).fill(Infinity), low = new Array(ew).fill(-Infinity), west = new Array(eh).fill(Infinity), east = new Array(eh).fill(-Infinity);
    for (let y = 0; y < eh; y++) for (let x = 0; x < ew; x++) if (px[(y * ew + x) * 4 + 3] > 90) { mine[y * ew + x] = 1; all[(y + top) * w + x + left] = 1; high[x] = Math.min(high[x], y); low[x] = Math.max(low[x], y); west[y] = Math.min(west[y], x); east[y] = Math.max(east[y], x); }
    own[a] = { left, top, ew, high, low, west, east, sum: sums(ew, eh, mine) };
  }
  const ways = new Uint8Array(w * h), marks = new Uint8Array(w * h);
  const put = (t, x, y) => { x = Math.floor((x - X) / CELL); y = Math.floor((y - Y) / CELL); if (x >= 0 && y >= 0 && x < w && y < h) t[y * w + x] = 1; };
  for (const [, , x1, y1, x2, y2, ...curve] of r.links) if (!curve.length) { const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / CELL * 1.5); for (let i = 0; i <= n; i++) { const x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n; put(ways, x, y); } }
  for (let i = 0; i < all.length; i++) if (all[i]) ways[i] = 0; // only what one sees of a line
  for (const d of dots) if (d.region === r.id && d.kind !== 'people') put(marks, ...d.p);
  const g = { X, Y, own, all: sums(w, h, all), ways: sums(w, h, ways), marks: sums(w, h, marks) };
  grids.set(r.id, g);
  return g;
}
export const forget = () => grids.clear(); // when the marks have changed

/** the places for the name of an area, the best ones first: [[y, above or below, 0, x, left or right of it], how bad].
 *  The player wants a name exactly in the middle above its area. Only if something is in the way there: in the middle below, then beside a small one, then not quite in the middle */
const WISH = { grm_b05: 1, pbc_a02: 1, ozm_b03: 1, pbc_a03: -1, pbc_b01: -1, pbc_b03: -1, hne_b01: -1, dor_e01: -1, rbl_q01: -1 }; // where the player wants them, whatever else is there: 1 below, -1 above
const LOOK = [.62, .95, 1.5]; // the zooms at which a place is judged
function places(g, a, e, n) {
  const o = g.own[a], filled = o.high.map((v, i) => v < Infinity ? i : -1).filter(i => i >= 0); if (!filled.length) return [];
  const out = [], hw = n.w * n.size / 2 + 4, tall = n.lines.length * n.size * 1.12 + 4, half = hw / 1.05 / CELL, high = tall / 1.05 / CELL;
  const [ex, ey, ew, eh] = extent(e), mid = (ex + ew / 2 - g.X) / CELL, centre = (ey + eh / 2 - g.Y) / CELL, eye = { [-1]: (middle(e, -1) - g.X) / CELL, 1: (middle(e, 1) - g.X) / CELL }, wide = ew / CELL, long = eh / CELL;
  const add = (x, y, side, ax, bad) => {
    const cover = k => { // how much of the name stands on its own area and on others, and what else is below it
      const w = hw / k / CELL, t = tall / k / CELL / 2, gap = room(n, k) / k / CELL, cx = x + ax * (w + gap), cy = y + side * (t + gap), x1 = Math.round(cx - w), x2 = Math.round(cx + w), y1 = Math.round(cy - t), y2 = Math.round(cy + t), size = (x2 - x1) * (y2 - y1) || 1;
      const mine = o.sum(x1 - o.left, y1 - o.top, x2 - o.left, y2 - o.top), others = g.all(x1, y1, x2, y2) - mine;
      const hollow = side && o.sum(0, y1 - o.top, x1 - o.left, y2 - o.top) && o.sum(x2 - o.left, y1 - o.top, o.ew, y2 - o.top) ? 1 : 0; // its own area to the left and to the right: it looks as if it stood on it
      return [mine / size, others / size, Math.min(1, g.ways(x1, y1, x2, y2) * k * CELL / tall), Math.min(3, g.marks(x1, y1, x2, y2)), hollow];
    };
    for (const k of LOOK) { const [mine, others, way, marks, hollow] = cover(k); bad += (mine * 2.5 + others * 9 + way * 1.2 + marks * .2 + hollow * .25) * (k < .9 ? .6 : 1); }
    out.push([[g.Y + y * CELL, side, 0, g.X + x * CELL, ax], bad, cover]);
  };
  for (const [side, list, pick] of [[-1, o.high, Math.min], [1, o.low, Math.max]]) if (!WISH[a] || WISH[a] === side) for (let i = -14; i <= 14; i++) {
    const mid = eye[side], left = o.left + filled[0], right = o.left + filled[filled.length - 1] + 1, x = mid + i / 14 * (wide / 2 + half * .6), at = x - o.left - .5, under = list.slice(Math.max(0, Math.floor(at - half)), Math.ceil(at + half) + 1).filter(Number.isFinite); if (!under.length || Math.min(x + half, right) - Math.max(x - half, left) < Math.min(half * 2, right - left) * .55) continue; // at least half of it stands above its own area
    const top = pick(...under) + (side > 0 ? 1 : 0), rest = filled.filter(c => Math.abs(c - at) <= half + 1 && Math.abs(list[c] - top) <= 3), lean = Math.min(1, Math.abs((rest[0] + rest[rest.length - 1]) / 2 - at) / half); // in the middle of what it stands on
    add(x, o.top + top, side, 0, (side > 0 ? .5 : 0) + lean * .25 + (i ? .25 + Math.abs(x - mid) / Math.max(wide / 2, half * .8) * 2 : 0) * (WISH[a] ? 1.6 : 1));
  }
  for (const [side, y] of [[-1, ey], [1, ey + eh]]) if (!WISH[a] || WISH[a] === side) { // in the middle above or below all of it, also where it is hollow there
    const at = (y - g.Y) / CELL, list = side < 0 ? o.high : o.low, own = list.slice(Math.max(0, Math.floor(mid - o.left - half)), Math.ceil(mid - o.left + half) + 1).filter(Number.isFinite), gap = own.length ? Math.abs((side < 0 ? Math.min(...own) : Math.max(...own)) + o.top - at) / high : 2;
    if (gap > .3) add(eye[side], at, side, 0, (side > 0 ? .5 : 0) + .2 + Math.min(1.5, gap * .3));
  }
  if (!WISH[a]) for (const [ax, list, pick] of [[-1, o.west, Math.min], [1, o.east, Math.max]]) for (const i of [0, -1, 1]) { // beside it
    const y = centre + i * Math.max(0, long / 2 - high / 2) * .6, at = y - o.top, near = list.slice(Math.max(0, Math.floor(at - high / 2)), Math.ceil(at + high / 2) + 1).filter(Number.isFinite); if (!near.length) continue;
    add(o.left + pick(...near) + (ax > 0 ? 1 : 0), y, 0, ax, (ax > 0 ? 1.15 : 1.3) + (i ? .4 : 0) + Math.min(1.2, wide / half * .35)); // the wider the area, the stranger it looks there
  }
  return out.sort((p, q) => p[1] - q[1]);
}
function exact([y, side, , x, ax], e, n) { // the same place, but measured at the outline itself
  const w = (n.w * n.size / 2 + 4) / 1.05, t = n.lines.length * n.size * .56 / 1.05;
  const v = side ? edge(e, x - w, x + w, side) : ax ? edge(e, y - t, y + t, ax, false) : null;
  if (v == null || Math.abs(v - (side ? y : x)) > CELL * 2.5) return [y, side, 0, x, ax];
  return side ? [v, side, 0, x, ax] : [y, side, 0, v, ax];
}

export function placeNames(f, dots) {
  const { G } = S, list = [], ctx = document.createElement('canvas').getContext('2d'), measure = (l, w) => { ctx.font = `${w} 100px ${FONT}`; return Math.max(...l.map(s => ctx.measureText(s).width)) / 100; };
  const box = (n, spot, k) => nameBox({ ...n, spot }, k, f);
  const badge = 9 * Math.min(1.4, f), badges = G.regions.filter(r => r.checks.length).map(r => [r.box[0] + r.box[2] / 2, r.box[1] + r.box[3] / 2]);
  const hits = (a, b) => Math.abs(a[0] - b[0]) < a[2] + b[2] && Math.abs(a[1] - b[1]) < a[3] + b[3];
  const roomFrom = (n, spot, first, last) => { // from which zoom step on nothing is in the way
    let i = last;
    while (i > first) {
      const k = STEPS[i - 1], b = box(n, spot, k);
      if (i <= NEAR && badges.some(q => hits(b, [q[0] * k, q[1] * k, badge, badge]))) break;
      if (list.some(o => o.from <= k && k < o.to && hits(b, box(o, o.spot, k)))) break;
      i--;
    }
    return i < last ? STEPS[i] : Infinity;
  };
  const plain = (n, spot, k) => { const size = nameSize(n, k, f), hh = n.lines.length * size * .56 + 2, hw = n.w * size / 2 + 5; return { x: spot[3] ?? n.x, y: spot[0], push: (spot[4] || 0) * (hw + 3), lift: spot[1] * (hh + 3), hw, hh, from: n.from, to: n.to }; };
  const between = (d, c, far) => { if (Math.abs(d) < 1e-9) return Math.abs(c) < far ? [0, Infinity] : null; const s = [(-far - c) / d, (far - c) / d].sort((q, r) => q - r); return s[1] > 0 ? s : null; }; // the zooms at which two names are this near
  const clearFrom = (p, near) => { // the same for a name of an area, worked out at once: up to which zoom is one of the others in the way?
    let k = SHOW;
    for (const o of near) {
      const h = between(p.x - o.x, p.push - o.push, p.hw + o.hw), v = h && between(p.y - o.y, p.lift - o.lift, p.hh + o.hh); if (!v) continue;
      const a = Math.max(o.from, h[0], v[0]), b = Math.min(o.to, h[1], v[1]);
      if (a < b && b > k) k = b;
    }
    return STEPS.find(q => q >= k - 1e-9) ?? Infinity;
  };
  const add = (n, spots, first, always, last = STEPS.length) => { // shown between two zoom steps
    let best = null;
    n.to = STEPS[last] || Infinity;
    for (const spot of spots) {
      const from = roomFrom(n, spot, first, last);
      if (!best || from < best.from * (spot[1] || spot[2] ? .8 : .5)) best = { spot, from }; // on top of its place only when that helps a lot
    }
    list.push(Object.assign(n, best, { from: Math.min(best.from, always) }));
  };
  for (const r of [...G.regions].sort((a, b) => b.checks.length - a.checks.length || a.id - b.id)) {
    const [bx, by, bw, bh] = r.box, l = lines1(r.name);
    const n = { region: r.id, base: [bx, by], text: r.name, lines: l, x: bx + bw / 2, half: bw / 2, w: measure(l, 700) }, above = [by - (r.labels ? 75 : 0), -1];
    add({ ...n, key: 'far:' + r.name }, [r.labels ? above : [by + 20, -1]], 0, Infinity, NEAR); // all of Ivalice: always in the middle above its region, never beside it
    if (r.fly) { ctx.font = `italic 600 12px ${FONT}`; Object.assign(n, { sub: r.fly, subw: ctx.measureText(r.fly).width }); } // no line leads there: how one gets there stands below its name
    add({ ...n, key: 'title:' + r.name }, [[r.labels ? above[0] : by - 30, -1], [by + bh + 30, 1]], NEAR, STEPS[NEAR + 4]); // the names of the areas fit in between
  }
  for (const r of G.regions) for (const [s, x, y] of r.labels || []) add({ key: 'label:' + s, base: r.box.slice(0, 2), text: s, region: r.id, lines: lines1(s), label: true, size: 17 * f, x, half: 0, w: measure(lines1(s), 700) }, [[y, -1]], NEAR, STEPS[NEAR]);
  const rooms = G.regions.flatMap(r => r.rooms.map(a => ({ a, r, e: G.areas[a] }))).filter(x => x.e.name);
  const busy = ({ e }) => e.npcs.filter(n => n.shop != null || n.rewards).length * 4 + e.exits.length + e.layers[0].w * e.layers[0].h / 40000;
  const placed = x => PLACED.spots['area:' + x.a]; // these stand where they stand: the others find their places around them
  for (const { a, r, e } of rooms.sort((p, q) => !placed(p) - !placed(q) || busy(q) - busy(p) || (p.a < q.a ? -1 : 1))) {
    const text = G.versions[a] ? e.name.replace(/ \(.*\)$/, '') : nameOnMap(e.name), ls = lines(said(text)), n = { key: 'area:' + a, base: [e.x, e.y], text, area: a, region: r.id, lines: ls, size: 13.5 * f, x: e.x + e.layers[0].w / 2, w: measure(ls, 600), to: Infinity };
    const [bx, by, bw, bh] = r.box, near = list.filter(o => { const y = o.spot[0], x = o.spot[3] ?? o.x; return o.to > SHOW && x > bx - 900 && x < bx + bw + 900 && y > by - 300 && y < by + bh + 300; }).map(o => plain(o, o.spot, .42));
    const own = placed({ a }); let best = own && { spot: [e.y + own[1], own[3], 0, e.x + own[0], own[2]], from: SHOW, all: 0 };
    if (!own) for (const [spot, bad, cover] of places(grid(r, dots), a, e, n)) {
      let from = clearFrom(plain(n, spot, 1), near);
      while (from < 1 && cover(from)[1] > .18) from *= 1.13; // so far out it would hide its neighbour
      const all = bad + Math.log2(Math.min(from, 8) / SHOW) * .5;
      if (!best || all < best.all) best = { spot: exact(spot, e, n), from, all, bad };
    }
    if (!best) best = { spot: [e.y, -1], from: Infinity };
    list.push(Object.assign(n, best, { from: Math.min(best.from, 3.6) }));
  }
  return list;
}
const lines1 = s => said(s).split('\n'); // these stay on one line unless the player wants two
export const nameOnMap = s => s.replace('(Water Is Drained)', '(Drained)').replace('(Water Is Not Drained)', '(Flooded)');

/** the places the player has given them in Edit Mode. own(key) -> [x, y, which side of the name stands there, above or below it, zoom]. near: only around this name, for while it is being dragged */
export function ownPlaces(list, f, own, near) {
  for (const n of list) { const p = own(n.key); n.at = p ? [n.base[0] + p[0], n.base[1] + p[1], p[2] || 0, p[3] || 0, p[4] || 1] : null; }
  const at = near && S.G.regions[list.find(n => n.key === near)?.region]?.box, by = r => !at || r.box[0] < at[0] + at[2] + 300 && r.box[0] + r.box[2] > at[0] - 300 && r.box[1] < at[1] + at[3] + 300 && r.box[1] + r.box[3] > at[1] - 300;
  settle(list.filter(n => n.to > SHOW && by(S.G.regions[n.region])), f, STEPS.length - 1, NEAR);
  if (!near || near.startsWith('far:')) settle(list.filter(n => n.to <= SHOW), f, NEAR, 0, S.G.regions.filter(r => r.checks.length).map(r => [r.box[0] + r.box[2] / 2, r.box[1] + r.box[3] / 2])); // around the numbers of all of Ivalice
}
const GIVE = [26, 16], FAR = [30, 24], TIGHT = .94; // so many pixels a name gives way at most, to the side and up or down, FAR: when all of Ivalice is in view; how much of its box the letters fill
function settle(names, f, first, last, numbers = []) { // from near to far: whoever has to hide at one zoom step stays hidden further out
  const [ASIDE, LIFT] = last < NEAR ? FAR : GIVE;
  const l = names.map((n, i) => ({ n, i, x: 0, y: 0, up: n.label ? 9 : n.area || last < NEAR ? 1 : 5 })), badge = 9 * Math.min(1.4, f) + 1; // up: how firmly it stands
  for (const o of l) { o.n.slide = []; o.n.from = last ? STEPS[last] : 0; }
  let left = [...l, ...numbers.map(p => ({ p, i: -1 }))];
  for (let s = first; s >= last; s--) {
    const k = STEPS[s]; let pairs = null;
    for (const o of left) {
      if (o.p) { const x = o.p[0] * k, y = o.p[1] * k; Object.assign(o, { x, y, x0: x, y0: y, hw: badge, hh: badge, ax: 0, ay: 0, firm: 99 }); continue; }
      const [x, y, hw, hh] = rest(o.n, k, f), free = o.n.at ? Math.max(0, Math.min(1, Math.log(o.n.at[4] / k) / .25)) : 1; // what the player has put somewhere stays there at that zoom
      Object.assign(o, { x0: x, y0: y, hw, hh: hh * TIGHT, ax: ASIDE * free, ay: LIFT * free, x: x + Math.max(-ASIDE * free, Math.min(ASIDE * free, o.x)), y: y + Math.max(-LIFT * free, Math.min(LIFT * free, o.y)), firm: free ? o.up : 99 });
    }
    for (;;) {
      if (!pairs) { pairs = []; const q = [...left].sort((a, b) => a.x0 - a.hw - b.x0 + b.hw); for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length && q[j].x0 - q[j].hw < q[i].x0 + q[i].hw + 2 * ASIDE; j++) if (Math.abs(q[i].y0 - q[j].y0) < q[i].hh + q[j].hh + 2 * LIFT) pairs.push([q[i], q[j]]); }
      const moved = new Set(pairs.flat());
      for (let turn = 0; turn < 36; turn++) {
        if (turn < 26) for (const o of moved) { o.x += (o.x0 - o.x) * .15; o.y += (o.y0 - o.y) * .15; } // back home, as far as the others let it
        let still = true;
        for (const [a, b] of pairs) {
          const ox = a.hw + b.hw - Math.abs(a.x - b.x), oy = a.hh + b.hh - Math.abs(a.y - b.y); if (ox <= 0 || oy <= 0 || a.firm === 99 && b.firm === 99) continue;
          still = false;
          const flat = ox < oy * 2 && ox < a.ax + b.ax, t = b.firm / (a.firm + b.firm), d = flat ? ox + .2 : oy + .2, way = flat ? (a.x < b.x ? -1 : 1) : a.y < b.y || a.y === b.y && a.i < b.i ? -1 : 1;
          if (flat) { a.x += way * d * t; b.x -= way * d * (1 - t); } else { a.y += way * d * t; b.y -= way * d * (1 - t); }
        }
        for (const o of moved) { o.x = Math.max(o.x0 - o.ax, Math.min(o.x0 + o.ax, o.x)); o.y = Math.max(o.y0 - o.ay, Math.min(o.y0 + o.ay, o.y)); }
        if (still && turn >= 26) break;
      }
      const bad = pairs.filter(([a, b]) => a.hw + b.hw - Math.abs(a.x - b.x) > 2 && a.hh + b.hh - Math.abs(a.y - b.y) > 2 && !(a.firm === 99 && b.firm === 99)); if (!bad.length) break;
      const count = new Map(); for (const p of bad) for (const o of p) if (o.firm < 5) count.set(o, (count.get(o) || 0) + 1); if (!count.size) break;
      const [out] = [...count].sort((a, b) => b[1] - a[1] || b[0].i - a[0].i)[0]; // the one that is in the way of the most others, or the less important one
      out.n.from = STEPS[s + 1] ?? Infinity; for (let i = s; i >= last; i--) out.n.slide[i] = out.n.slide[s + 1];
      left = left.filter(o => o !== out); pairs = pairs.filter(p => !p.includes(out));
    }
    for (const o of left) { o.x -= o.x0; o.y -= o.y0; if (o.n && Math.abs(o.x) + Math.abs(o.y) > .4) o.n.slide[s] = [o.x, o.y]; }
  }
  for (const { n } of l) if (n.at) n.from = Math.min(n.from, n.at[4]); // never hidden at the zoom it was put there
}
