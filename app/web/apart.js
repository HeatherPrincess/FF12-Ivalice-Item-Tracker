// Marks that stand almost on the same spot could not be told apart or clicked. Zoomed out they move apart, just as far as their
// pictures need; the closer you zoom in, the closer they come to where the things really are.
import { STEPS } from './names.js';

const WIDE = { chest: 1.3, gift: 1.15, mark: 1.15, crystal: 1.2, strahl: 1.25, road: 1.25, glint: 1.15, way: 1.2, stone: 1.2, people: .6 }; // half the size of a picture
const LIGHT = { foe: 4, chest: 1.6, people: 3, glint: 1.6 }; // these make room for the others
const FAR = 18; // pixels, at most
export const markSize = k => Math.max(4, Math.min(10, 3.5 + k * 3.4));

function settle(dots, k) { // -> Map: mark -> [x, y] in pixels away from its spot
  const r = markSize(k), tight = Math.max(.6, Math.min(1, k * 1.6)), l = dots.map((d, i) => ({ d, i, x: d.p[0] * k, y: d.p[1] * k, w: (WIDE[d.kind] || 1) * r, m: d.own ? 0 : LIGHT[d.kind] || 1 })); // what the player has moved stays there
  for (const o of l) { o.x0 = o.x; o.y0 = o.y; }
  l.sort((a, b) => a.x - b.x);
  const pairs = [];
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].x - l[i].x < r * 2.6 + 2 * FAR; j++) if (Math.abs(l[j].y - l[i].y) < r * 2.6 + 2 * FAR) pairs.push([l[i], l[j], (l[i].w + l[j].w) * tight + .5]);
  for (let turn = 0; turn < 60; turn++) {
    let still = true;
    for (const [a, b, need] of pairs) {
      if (!a.m && !b.m) continue;
      let dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy);
      if (n >= need) continue;
      if (n < .5) { const t = (a.i * 7 + b.i * 3) % 12 * Math.PI / 6; dx = Math.cos(t); dy = Math.sin(t); n = 1; }
      const s = (need - Math.hypot(b.x - a.x, b.y - a.y)) / n * .5 / (a.m + b.m), q = turn < 50 ? 1 : .6; still = still && need - n < .4;
      a.x -= dx * s * a.m * 2 * q; a.y -= dy * s * a.m * 2 * q; b.x += dx * s * b.m * 2 * q; b.y += dy * s * b.m * 2 * q;
    }
    for (const o of l) { const dx = o.x - o.x0, dy = o.y - o.y0, n = Math.hypot(dx, dy); if (n > FAR) { o.x = o.x0 + dx * FAR / n; o.y = o.y0 + dy * FAR / n; } }
    if (still) break;
  }
  return new Map(l.filter(o => Math.hypot(o.x - o.x0, o.y - o.y0) > .3).map(o => [o.d, [o.x - o.x0, o.y - o.y0]]));
}

let done = new Map();
export const resettle = () => { done = new Map(); };
/** how far a mark is away from its spot at zoom k. shown(region, k): the marks of a region that are drawn at that zoom */
export function shift(d, k, shown) {
  const at = Math.max(0, Math.min(STEPS.length - 1.001, Math.log(k / STEPS[0]) / Math.log(STEPS[1] / STEPS[0]))), i = Math.floor(at), t = at - i;
  const get = n => { const key = d.region + '/' + n; let m = done.get(key); if (!m) done.set(key, m = settle(shown(d.region, STEPS[n]), STEPS[n])); return m.get(d); };
  const a = get(i), b = get(i + 1);
  return a || b ? [(a?.[0] || 0) * (1 - t) + (b?.[0] || 0) * t, (a?.[1] || 0) * (1 - t) + (b?.[1] || 0) * t] : null;
}
