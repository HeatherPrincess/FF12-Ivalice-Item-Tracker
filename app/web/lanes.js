// The dashed lines from region to region: tools/lines.py gives every one a lane of its own. Here they are drawn, get a sign at both ends that says where they lead, and answer to the mouse.
import { S, drawnAs } from './store.js';
import { FONT, SHOW, STEPS } from './names.js';

let all = [], of = null; // { id, at: [area, area], region: [r, r], way: [[x, y], ...], one: only from the first to the second, box }
export function lanes() {
  if (of === S.G) return all;
  of = S.G; kept.clear();
  return all = S.G.world.roads.map((r, id) => {
    const way = []; for (let i = 0; i < r.way.length; i += 2) way.push([r.way[i], r.way[i + 1]]);
    const x = way.map(p => p[0]), y = way.map(p => p[1]);
    return { id, at: r.at, region: r.at.map(a => S.G.areas[a].region), way, one: !!r.one, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] };
  });
}
export const touches = (r, picked) => !!picked && (picked.area ? r.at.includes(drawnAs(picked.area)) : r.region.includes(picked.region)); // does it start at what is chosen?

// ---------------------------------------------------------------- the lines
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
export function bend(ctx, l, soft) { // round corners
  ctx.moveTo(...l[0]);
  for (let i = 1; i < l.length - 1; i++) {
    const p = l[i], [a, b] = [l[i - 1], l[i + 1]].map(q => { const t = Math.min(.5, soft / (far(p, q) || 1)); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; });
    ctx.lineTo(...a); ctx.quadraticCurveTo(...p, ...b);
  }
  ctx.lineTo(...l[l.length - 1]);
}
export function drawLanes(ctx, X, Y, k, C, lit) { // lit: which ones shine
  const wide = Math.max(1.2, Math.min(3, k * 5)), list = [...lanes()].sort((a, b) => lit(a) - lit(b));
  for (const r of list) {
    const on = lit(r), l = r.way.map(p => [X(p[0]), Y(p[1])]), line = (color, width, dash = []) => { ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); bend(ctx, l, 40 * k); ctx.stroke(); };
    ctx.globalCompositeOperation = 'destination-out'; line('#000', wide + 7); // where two of them cross, the one below makes room: so one sees which end belongs to which
    ctx.globalCompositeOperation = 'source-over';
    if (on) { line(C.halo, wide + 4); line(C.lit, wide + .8); } else line(C.road, wide, [7, 6]);
  }
  ctx.setLineDash([]);
}
/** the line somebody follows from area a to area b, from p to q; null if there is none. regions: those of the two areas */
export function laneFrom([r, s], p, q) {
  if (r == null || s == null || r === s) return null;
  const l = lanes().filter(x => x.region[0] === r && x.region[1] === s || x.region[0] === s && x.region[1] === r).map(x => x.region[0] === r ? x.way : [...x.way].reverse());
  const best = l.map(x => [far(x[0], p) + far(x[x.length - 1], q), x]).sort((x, y) => x[0] - y[0])[0];
  return best && best[0] < 220 ? [p, ...best[1], q] : null;
}

// ---------------------------------------------------------------- the signs. All of it in pixels of the whole map, so that they stay where they are while one drags it
const kept = new Map(), TALL = .6;
export const font = f => `italic 600 ${12 * f}px ${FONT}`, pen = document.createElement('canvas').getContext('2d');
const signText = (r, end) => `${r.one && end ? 'From' : 'To'} ${S.G.regions[r.region[1 - end]].name}`;
const hits = (a, b, gap = 0) => Math.abs(a[0] - b[0]) < a[2] + b[2] + gap && Math.abs(a[1] - b[1]) < a[3] + b[3] + gap; // boxes: [middle x, middle y, half width, half height]
function cuts([x, y, w, h], p, q) { // does the line from p to q go through the box?
  let a = 0, b = 1;
  for (const [u, d, lo, hi] of [[p[0], q[0] - p[0], x - w, x + w], [p[1], q[1] - p[1], y - h, y + h]]) {
    if (Math.abs(d) < 1e-9) { if (u < lo || u > hi) return false; continue; }
    const s = [(lo - u) / d, (hi - u) / d].sort((m, n) => m - n); a = Math.max(a, s[0]); b = Math.min(b, s[1]);
  }
  return a < b;
}
/** where the signs stand at zoom k. names: the boxes of the names shown now; marks(regions): where icons stand; ground(x, y, region): is there an area? */
export function signs(k, f, stamp, { names, marks, ground }) {
  if (k <= SHOW) return [];
  const step = Math.floor(Math.log(k / STEPS[0]) / Math.log(1.13)), key = `${step} ${f} ${stamp}`;
  if (!kept.has(key)) { if (kept.size > 60) kept.clear(); kept.set(key, place(STEPS[0] * 1.13 ** step, f, names, marks, ground)); }
  return kept.get(key).map(s => ({ ...s, box: [...along(s.lane, s.end, s.d / k).map((v, i) => v * k + s.push[i]), s.w, s.h] }));
}
function along(r, end, d) { // the spot so far away from one end, in units of the map
  const l = end ? [...r.way].reverse() : r.way;
  for (let i = 1; i < l.length; i++) { const m = far(l[i - 1], l[i]); if (d <= m || i === l.length - 1) { const t = Math.min(1, d / (m || 1)); return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t]; } d -= m; }
}
function place(k, f, named, marks, ground) {
  const out = [], names = named(k), h = 12 * f * TALL + 2, parts = lanes().flatMap(r => r.way.slice(1).map((p, i) => { const q = r.way[i]; return { r, p: [p[0] * k, p[1] * k], q: [q[0] * k, q[1] * k], box: [(p[0] + q[0]) / 2 * k, (p[1] + q[1]) / 2 * k, Math.abs(p[0] - q[0]) / 2 * k, Math.abs(p[1] - q[1]) / 2 * k] }; }));
  pen.font = font(f);
  const put = (text, more, spots) => { // the best of these spots, or none
    const w = pen.measureText(text).width / 2 + 4, all = spots.map(s => s.p), x = all.map(p => p[0]), y = all.map(p => p[1]); let best = null, limit = 9.5;
    const about = [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2, (Math.max(...x) - Math.min(...x)) / 2 + w, (Math.max(...y) - Math.min(...y)) / 2 + h]; // only what is near counts
    const words = [...names, ...out.map(o => [o.box[0], o.box[1], o.box[2] + 3, o.box[3] + 3])].filter(n => hits(about, n, 1)), others = parts.filter(l => l.r !== more.lane && hits(about, l.box, 9)), marks = more.marks.map(m => [m[0] * k, m[1] * k, 7, 7]).filter(m => hits(about, m));
    for (const s of spots.sort((a, b) => a.bad - b.bad)) {
      if (s.bad >= limit) break;
      const b = [...s.p, w, h], wide = [b[0], b[1], w + 9, h + 7]; if (hits(b, [...s.end, 9, 9]) || words.some(n => hits(b, n, 1))) continue;
      let bad = s.bad; const met = new Map();
      for (const l of others) if (hits(wide, l.box) && cuts(wide, l.p, l.q)) met.set(l.r, met.get(l.r) || cuts(b, l.p, l.q)); // a sign on or close to another line looks as if it belonged to that one
      for (const on of met.values()) bad += on ? 4.5 : 1.5;
      for (const m of marks) if (hits(b, m)) bad += 1;
      for (const x of [-.9, -.45, 0, .45, .9]) for (const y of [-.7, .7]) if (bad < limit && ground((b[0] + x * w) / k, (b[1] + y * h) / k)) bad += .9;
      if (bad < limit) { limit = bad; best = { ...s, box: b }; }
    }
    if (best) out.push({ text, lane: more.lane, end: more.end, d: best.d, push: best.push, w, h, box: best.box });
  };
  for (const r of lanes()) {
    const l = r.way.map(p => [p[0] * k, p[1] * k]), long = l.slice(1).reduce((n, p, i) => n + far(p, l[i]), 0);
    for (const end of [0, 1]) {
      const spots = [], own = end ? l[l.length - 1] : l[0], w = pen.measureText(signText(r, end)).width / 2 + 4;
      for (let d = 6; d < Math.min(long * .62, 260); d += 6) {
        const p = along(r, end, d / k).map(v => v * k);
        for (const [x, y, bad] of [[0, 0, 0], [w + 6, 0, 1.2], [-w - 6, 0, 1.2], [0, h + 5, 1.2], [0, -h - 5, 1.2]]) spots.push({ d, push: [x, y], p: [p[0] + x, p[1] + y], bad: bad + d / 22, end: own }); // on the line, or else right beside it
      }
      put(signText(r, end), { lane: r, end, marks: marks([r.region[end]]) }, spots);
    }
  }
  return out;
}
export function drawSigns(ctx, list, X, Y, f, C, lit) { // X, Y: from pixels of the whole map to the canvas
  ctx.font = font(f); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeStyle = C.halo; ctx.lineWidth = 3.5;
  for (const s of list) { const x = X(s.box[0]), y = Y(s.box[1]); ctx.fillStyle = lit(s.lane) ? C.lit : C.dim; ctx.strokeText(s.text, x, y); ctx.fillText(s.text, x, y); }
}

// ---------------------------------------------------------------- under the mouse
export function laneAt(x, y, k, list) { // x, y in pixels of the whole map
  const s = list.find(s => Math.abs(s.box[0] - x) < s.box[2] && Math.abs(s.box[1] - y) < s.box[3]); if (s) return s.lane;
  let best = null, bd = 7;
  for (const r of lanes()) {
    if (x < r.box[0] * k - 8 || y < r.box[1] * k - 8 || x > r.box[2] * k + 8 || y > r.box[3] * k + 8) continue;
    for (let i = 1; i < r.way.length; i++) {
      const [ax, ay] = r.way[i - 1], ux = (r.way[i][0] - ax) * k, uy = (r.way[i][1] - ay) * k, t = Math.max(0, Math.min(1, ((x - ax * k) * ux + (y - ay * k) * uy) / (ux * ux + uy * uy || 1))), d = Math.hypot(ax * k + ux * t - x, ay * k + uy * t - y);
      if (d < bd) { bd = d; best = r; }
    }
  }
  return best;
}
export const otherEnd = (r, x, y) => far(r.way[0], [x, y]) > far(r.way[r.way.length - 1], [x, y]) ? 0 : 1; // the one that is further away from here
export function laneText(r, x, y) { // [what it connects, the two areas, what a click does]
  const { areas, regions } = S.G, sign = r.one ? '\u2192' : '\u2194', to = regions[r.region[otherEnd(r, x, y)]].name;
  return [r.region.map(i => regions[i].name).join(` ${sign} `), r.at.map(a => areas[a].name).join(` ${sign} `), `Click to Go to ${to}`];
}
