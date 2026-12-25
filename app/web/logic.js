// Unlock logic. Pure functions: give it requirements and what you own, get back what is open and why.
// Requirement text looks like AND(I(8071)|OR(I(80E0)|I(Jahara))): items by their id, places and events by their name.
// tools/rules.py makes these texts from the Randomizer's own rules.

export function parse(text) {
  let i = 0;
  const node = () => {
    let name = '';
    while (i < text.length && !'(|)'.includes(text[i])) name += text[i++];
    if (text[i] !== '(') return { t: 'atom', v: name };
    i++;
    const args = [node()];
    while (text[i] === '|') { i++; args.push(node()); }
    i++;
    if (name === 'V' || name === 'N') return { t: 'item', id: `${name}:${args[0].v}`, n: 1 }; // an area that was visited, a boss that is not beaten yet
    if (name === 'I') return { t: 'item', id: args[0].v, n: args[1] ? +args[1].v : 1 };
    if (name === 'SELECT') return { t: 'some', n: +args[0].v, of: args.slice(1) };
    if (name === 'OR') return args.length === 1 ? args[0] : { t: 'some', n: 1, of: args };
    return { t: 'all', of: args };
  };
  return text ? node() : { t: 'all', of: [] };
}

const cache = new Map();
export const req = text => { if (!cache.has(text)) cache.set(text, parse(text || '')); return cache.get(text); };

export function check(node, w) {
  if (node.t === 'all') return node.of.every(x => check(x, w));
  if (node.t === 'some') return node.of.filter(x => check(x, w)).length >= node.n;
  if (node.t === 'item') return (w.have(node.id) || 0) >= node.n;
  return false;
}

// have: id -> how many. rules: [{name, req, gives}] (ways into places, and events that open other things)
export function solve(have, rules) {
  const got = new Map(), done = new Set();
  const w = { got, have: id => got.get(id) ?? have(id), opened: done };
  for (let changed = true; changed;) {
    changed = false;
    rules.forEach((r, k) => {
      if (!done.has(k) && check(req(r.req), w)) {
        done.add(k); changed = true;
        for (const g of r.gives) got.set(g, (got.get(g) || 0) + 1);
      }
    });
  }
  return w;
}

// every id a requirement mentions
export function mentions(node, out = new Set()) {
  if (node.of) node.of.forEach(x => mentions(x, out));
  else if (node.id) out.add(node.id);
  return out;
}

// what is still missing, as a small tree: {ok, kind, n, id, parts}. Finished parts are kept so the player sees them ticked.
export function explain(node, w) {
  const ok = check(node, w);
  if (node.t === 'item') return { ok, kind: 'item', id: node.id, n: node.n, have: w.have(node.id) || 0 };
  return { ok, kind: node.t, n: node.n, parts: node.of.map(x => explain(x, w)) };
}

// what an item is asked for: by checks directly, and by rules that open a place
export function uses(id, rules, targets) {
  const asks = t => mentions(req(t.req)).has(id);
  return { direct: targets.filter(asks), opens: rules.filter(asks) };
}

// ---------------------------------------------------------------- the shortest ways to something
// A way is { need: Map(item -> how many it takes), acts: [events on the way that are still to be done], path: [places it leads through] }.
const KEEP = 6;
const NOTHING = { need: new Map(), acts: [], path: [] };
const join = (a, b) => {
  if (a === NOTHING) return b;
  if (b === NOTHING) return a;
  const need = new Map(a.need);
  for (const [i, n] of b.need) need.set(i, Math.max(need.get(i) || 0, n));
  return { need, acts: [...new Set([...a.acts, ...b.acts])], path: [...new Set([...a.path, ...b.path])] };
};
const covers = (a, b) => [...a.need].every(([i, n]) => (b.need.get(i) || 0) >= n); // whoever can do b can do a as well

// have: id -> how many; isPlace, isDone: name -> yes or no. Returns ways(requirement) -> the best few, the easiest first
export function waysFrom(have, rules, isPlace, isDone) {
  const price = c => { let p = 0; for (const [i, n] of c.need) p += 100 * (n - Math.min(n, have(i) || 0)); return p + 10 * c.acts.length + c.path.length; };
  const best = l => {
    const out = [];
    for (const c of l.map(c => [price(c), c]).sort((a, b) => a[0] - b[0]).map(x => x[1])) if (!out.some(o => covers(o, c))) { out.push(c); if (out.length === KEEP) break; }
    return out;
  };
  const known = new Map(), given = new Set(rules.flatMap(r => r.gives));
  const all = parts => parts.reduce((l, p) => best(l.flatMap(a => p.map(b => join(a, b)))), [NOTHING]);
  function ways(n) {
    if (n.t === 'all') return all(n.of.map(ways));
    if (n.t === 'some') {
      const kids = n.of.map(ways), pick = (k, left) => left === 0 ? [[]] : k === kids.length ? [] : [...pick(k + 1, left - 1).map(p => [kids[k], ...p]), ...pick(k + 1, left)];
      return best(pick(0, n.n).flatMap(all));
    }
    if (n.t !== 'item') return [];
    if (n.n === 1 && given.has(n.id)) return known.get(n.id) || [];
    return (have(n.id) || 0) >= n.n ? [NOTHING] : [{ need: new Map([[n.id, n.n]]), acts: [], path: [] }];
  }
  const same = (a, b) => a && a.length === b.length && a.every((c, k) => price(c) === price(b[k]) && covers(c, b[k]) && covers(b[k], c));
  for (let round = 0, changed = true; changed && round < 60; round++) {
    changed = false;
    for (const r of rules) {
      const through = ways(req(r.req));
      if (through.length) for (const g of r.gives) {
        const add = isPlace(g) ? { path: [g] } : isDone(g) ? {} : { acts: [g] };
        const next = best([...known.get(g) || [], ...through.map(c => ({ need: c.need, acts: [...new Set([...c.acts, ...add.acts || []])], path: c.path.includes(g) ? c.path : [...c.path, ...add.path || []] }))]);
        if (!same(known.get(g), next)) { known.set(g, next); changed = true; }
      }
    }
  }
  return node => ways(node);
}
