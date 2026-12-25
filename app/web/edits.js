// What the player has changed in Edit Mode: texts, and where names and icons stand on the map. Kept in the settings, so it counts for every playthrough.
// placed.js has the changes that were taken over for everybody.
import { setting, patch } from './store.js';
import { PLACED, TAKEN } from './placed.js';

const EMPTY = { texts: {}, spots: {} };
let local = null, timer = 0, failed = () => {}; // local: changes that are not saved yet
const read = new WeakMap();
export function edits() {
  if (local) return local;
  const e = setting('edits', null); if (!e) return EMPTY;
  if (!read.has(e)) read.set(e, { texts: without(e.texts, TAKEN.texts), spots: without(e.spots, PLACED.spots) });
  return read.get(e);
}
const without = (own, taken) => Object.fromEntries(Object.entries(own || {}).filter(([k, v]) => JSON.stringify(taken[k]) !== JSON.stringify(v))); // what was taken over just like that is no change any more
export const ownSpot = key => edits().spots[key] ?? PLACED.spots[key]; // relative to its area: [x, y], and for names which edge stands there, and the zoom it was put there at
export const ownText = key => edits().texts[key] ?? PLACED.texts[key]; // by the text as it was, "effect:" and the item, or "row:", the item and the row of its page
const stamps = new WeakMap();
export function stamp(what) { // changes whenever something of it does
  const o = edits()[what]; if (!stamps.has(o)) stamps.set(o, JSON.stringify(o));
  return stamps.get(o);
}

// ---------------------------------------------------------------- changing something, and taking it back
const past = []; let at = 0; // [what, key, value before]; at: when the last one was made
const listeners = [];
export const onEdit = f => listeners.push(f); // f(what, key)
function put(what, key, value) {
  const now = { ...edits(), [what]: { ...edits()[what] } };
  if (value == null) delete now[what][key]; else now[what][key] = value;
  local = now; clearTimeout(timer); timer = setTimeout(save, 350);
  listeners.forEach(f => f(what, key));
}
async function save() {
  const now = local; if (!now) return;
  try { await patch(['set', 'settings', 'edits', now]); if (local === now) local = null; } catch (e) { failed(e); }
}
export const onFail = f => { failed = f; };
export function change(what, key, value) { // value: nothing for the way it was at first
  const was = edits()[what][key], last = past[past.length - 1], now = Date.now();
  if (JSON.stringify(was) === JSON.stringify(value)) return;
  if (!(last && last[0] === what && last[1] === key && what === 'spots' && now - at < 900)) past.push([what, key, was]); // one push after the other is one change
  at = now; put(what, key, value);
}
export const canUndo = () => past.length > 0;
export function undo() { const l = past.pop(); if (l) { at = 0; put(...l); } return l; }
export function undoAll() { past.length = 0; const { texts, spots } = edits(); for (const k of Object.keys(texts)) put('texts', k); for (const k of Object.keys(spots)) put('spots', k); }
export const howMany = () => Object.keys(edits().texts).length + Object.keys(edits().spots).length;

// ---------------------------------------------------------------- texts
// A text is known by itself, with every number as #: "Restores 450 HP" also stands for "Restores 1,500 HP"
const NUMBER = /\d+(?:[.,:]\d+)*/g;
export const keyOf = text => text.replace(/\s+/g, ' ').trim().replace(NUMBER, '#');
export function pattern(original, wanted) { // how a changed text is kept: numbers of the original by their place, so that they stay up to date
  const n = original.match(NUMBER) || [], used = new Set();
  return wanted.replace(/[{}]/g, '').replace(NUMBER, x => { const i = n.findIndex((y, j) => y === x && !used.has(j)); if (i < 0) return x; used.add(i); return `{${i}}`; });
}
export function said(text) { // the player's text instead of this one, if there is one
  const own = ownText(keyOf(text)); if (own == null) return text;
  const n = text.match(NUMBER) || [];
  return own.replace(/\{(\d+)\}/g, (_, i) => n[i] ?? '');
}

// Whatever the app writes on the page is looked at once: changed texts take the place of the original ones
const seen = new WeakMap(), ATTRS = ['title', 'placeholder']; // text, or element -> what stood there at first, and what stands there now
const LEAVE = 'script, style, textarea, .asis, [data-own]'; // these stay as they are
const swap = s => { const [, a, core, b] = s.match(/^(\s*)([\s\S]*?)(\s*)$/); return /[a-z]/i.test(core) ? a + said(core) + b : s; };
function look(t) {
  const was = seen.get(t); if (was && was[1] === t.data) return;
  const now = swap(t.data); if (now === t.data) return void seen.delete(t);
  if (t.parentElement?.closest(LEAVE)) return;
  seen.set(t, [t.data, now]); t.data = now;
}
function lookAttrs(e) {
  for (const a of ATTRS) {
    const v = e.getAttribute?.(a); if (!v) continue;
    const all = seen.get(e) || {}; if (all[a]?.[1] === v) continue;
    const now = swap(v); if (now === v) { delete all[a]; continue; }
    if (e.closest(LEAVE)) continue;
    seen.set(e, { ...all, [a]: [v, now] }); e.setAttribute(a, now);
  }
}
function lookAll(root) {
  if (root.nodeType === 3) return look(root);
  if (root.nodeType !== 1) return;
  lookAttrs(root); root.querySelectorAll('[title], [placeholder]').forEach(lookAttrs);
  for (let w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), t; (t = w.nextNode());) look(t);
}
export const firstText = t => { const s = seen.get(t); return s && s[1] === t.data ? s[0] : t.data; }; // what stood there before the player changed it
export const firstAttr = (e, a) => { const s = seen.get(e)?.[a], v = e.getAttribute(a); return s && s[1] === v ? s[0] : v; };
let eye = null;
export const sayIn = root => { if (eye) lookAll(root); }; // at once, for whoever measures it right after
export function watchTexts() { // costs nothing as long as no text was changed
  const some = Object.keys(edits().texts).length || Object.keys(PLACED.texts).length;
  if (!some && !eye) return;
  if (!eye) {
    eye = new MutationObserver(l => { for (const m of l) if (m.type === 'childList') m.addedNodes.forEach(lookAll); else if (m.type === 'characterData') look(m.target); else lookAttrs(m.target); });
    eye.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTRS });
    shown = '';
  }
  const now = stamp('texts'); if (now === shown) return; shown = now;
  for (let w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), t; (t = w.nextNode());) { const f = firstText(t); if (f !== t.data) { seen.delete(t); t.data = f; } }
  document.body.querySelectorAll('[title], [placeholder]').forEach(e => { for (const a of ATTRS) { const f = e.getAttribute(a) && firstAttr(e, a); if (f && f !== e.getAttribute(a)) e.setAttribute(a, f); } seen.delete(e); });
  lookAll(document.body);
}
let shown = '';
