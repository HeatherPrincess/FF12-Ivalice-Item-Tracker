// The outlines of the areas, from "x y dx dy ...;..." in twentieths of a map unit.
import { S } from './store.js';

const paths = new Map();
function walk(name, point) { // every corner of every loop, in map units
  for (const loop of (S.shapes[name] || '').split(';')) { // nothing, as long as the running app is older than the shapes
    const n = loop.split(' ');
    for (let i = 0, x = 0, y = 0; i + 1 < n.length; i += 2) { x += +n[i]; y += +n[i + 1]; point(x / 20, y / 20, i); }
  }
}
export function shape(name) { // ready to draw; made once
  let p = paths.get(name), open = false;
  if (!p) {
    p = new Path2D();
    walk(name, (x, y, i) => { if (i) return p.lineTo(x, y); if (open) p.closePath(); p.moveTo(x, y); open = true; });
    if (open) p.closePath();
    paths.set(name, p);
  }
  return p;
}
const sizes = new WeakMap();
export function extent(e) { // of an area on the map, exactly as it is drawn: [x, y, width, height]
  if (!sizes.has(e)) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity; const L = e.layers[0], add = (x, y) => { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); };
    for (const l of e.layers) { const x = l.x0 - L.x0, y = l.z0 - L.z0; if (l.shape && S.shapes[l.shape]) walk(l.shape, (a, b) => add(x + a, y + b)); else { add(x, y); add(x + l.w, y + l.h); } }
    sizes.set(e, [x1, y1, x2 - x1, y2 - y1]);
  }
  const [x, y, w, h] = sizes.get(e); return [e.x + x, e.y + y, w, h];
}
const eyes = new WeakMap(), sketch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
/** where the eye sees the middle of an area, from left to right. What lies close to its name counts most, thin tails and far corners hardly. side: the name stands above it (-1) or below (1) */
export function middle(e, side = -1) {
  const [x, y, w, h] = extent(e); let m = eyes.get(e); if (!m) eyes.set(e, m = {});
  if (m[side] == null) {
    const cell = Math.max(1, Math.max(w, h) / 160), W = Math.ceil(w / cell) + 2, H = Math.ceil(h / cell) + 2, L = e.layers[0], c = sketch; if (c.canvas.width < W) c.canvas.width = W; if (c.canvas.height < H) c.canvas.height = H;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    for (const l of e.layers) { c.setTransform(1 / cell, 0, 0, 1 / cell, (e.x + l.x0 - L.x0 - x) / cell + 1, (e.y + l.z0 - L.z0 - y) / cell + 1); if (l.shape && S.shapes[l.shape]) c.fill(shape(l.shape), 'evenodd'); else c.fillRect(0, 0, l.w, l.h); }
    const px = c.getImageData(0, 0, W, H).data, tall = new Array(W).fill(0), top = new Array(W).fill(Infinity);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (px[(j * W + i) * 4 + 3] > 90) { tall[i]++; top[i] = Math.min(top[i], side < 0 ? j : H - j); }
    const first = Math.min(...top); let sum = 0, all = 0; for (let i = 0; i < W; i++) if (tall[i]) { const heavy = Math.exp(-(top[i] - first) * cell / (h * .1 + 5)) * tall[i]; sum += heavy * (i + .5); all += heavy; }
    const off = all ? (sum / all - W / 2) * cell : 0; m[side] = Math.abs(off) < w * .04 ? 0 : off;
  }
  return x + w / 2 + m[side];
}
export const HIDDEN = 12; // how big the spots are that the game's own map leaves out, in map units
export function edge(e, from, to, side, down = true) { // the highest (side -1) or lowest (1) point of its outline between two x; down false: the leftmost or rightmost between two y
  let best = null; const L = e.layers[0], p = down ? 0 : 1, q = 1 - p, seg = (a, b) => {
    if (a[p] > b[p]) [a, b] = [b, a]; if (b[p] < from || a[p] > to) return;
    const at = v => b[p] === a[p] ? null : a[q] + (b[q] - a[q]) * (v - a[p]) / (b[p] - a[p]);
    for (const v of [at(Math.max(from, a[p])) ?? a[q], at(Math.min(to, b[p])) ?? b[q]]) if (best == null || v * side > best * side) best = v;
  };
  for (const l of e.layers) if (l.shape && S.shapes[l.shape]) {
    const dx = e.x + l.x0 - L.x0, dy = e.y + l.z0 - L.z0; let first = null, last = null;
    walk(l.shape, (x, y, i) => { const c = [x + dx, y + dy]; if (!i) { if (first) seg(last, first); first = c; } else seg(last, c); last = c; }); if (first) seg(last, first);
  }
  return best;
}
// Some areas have two parts that lie so close to each other that they look like one from afar. The line between them, and how far apart they are.
const cracks = new Map();
const CLOSE = 9; // map units
export function seams(name) { // -> [{ line: [[x, y], ...], gap }] for every such line
  let out = cracks.get(name);
  if (out) return out;
  cracks.set(name, out = []);
  const loops = []; walk(name, (x, y, i) => { if (!i) loops.push([]); loops[loops.length - 1].push([x, y]); });
  const edges = l => l.map((p, i) => [p, l[(i + 1) % l.length]]), size = l => Math.abs(edges(l).reduce((s, [a, b]) => s + a[0] * b[1] - b[0] * a[1], 0)) / 2;
  const within = (p, l) => edges(l).filter(([a, b]) => (a[1] <= p[1]) !== (b[1] <= p[1]) && p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])).length % 2 === 1;
  const big = loops.filter(l => size(l) > 400), parts = big.filter(l => big.filter(o => o !== l && within(l[0], o)).length % 2 === 0);
  parts.forEach((l, i) => parts.slice(i + 1).forEach(o => {
    let run = null;
    for (const [a, b] of edges(l)) for (let n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2), j = 0; j < n; j++) {
      const p = [a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]; let near = null;
      for (const [c, d] of edges(o)) {
        const x = d[0] - c[0], y = d[1] - c[1], t = Math.max(0, Math.min(1, ((p[0] - c[0]) * x + (p[1] - c[1]) * y) / (x * x + y * y || 1))), q = [c[0] + x * t, c[1] + y * t], far = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (!near || far < near[1]) near = [q, far];
      }
      if (near[1] < CLOSE) { if (!run) out.push(run = { line: [], gap: 0 }); run.line.push([(p[0] + near[0][0]) / 2, (p[1] + near[0][1]) / 2]); run.gap += near[1]; } else run = null;
    }
  }));
  return cracks.set(name, out = out.filter(r => r.line.length > 4).map(r => ({ line: r.line, gap: r.gap / r.line.length }))).get(name);
}
