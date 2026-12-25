// Edit Mode: the bar at the bottom while it is on, the small box to change a text, and the list of everything that was changed.
import { S, esc } from './store.js';
import * as map from './map.js';
import { ownText, change, undo, undoAll, canUndo, howMany, edits, onEdit, onFail, keyOf, pattern, said, firstText, firstAttr, watchTexts } from './edits.js';
import { doing, moveFor, plainEffect, plainRow, rowKey } from './moves.js';

const $ = s => document.querySelector(s), bar = Object.assign(document.createElement('div'), { id: 'editbar', className: 'asis' });
let on = false, box = null, showAll = () => {}, note = '';
export const editOn = () => on;
export function setEdit(v) {
  on = v; document.body.toggleAttribute('data-edit', v); map.editMap(v); closeBox(); note = '';
  try { sessionStorage.edit = v ? '1' : ''; } catch { /* then it is off after a reload */ }
  drawBar();
}
const onMap = () => document.body.dataset.view === 'map';
function drawBar() {
  if (!on) return void bar.remove();
  if (!bar.isConnected) $('#foot').prepend(bar);
  const n = howMany(), t = map.chosenName(), moved = map.chosenKey() && edits().spots[map.chosenKey()];
  const html = `<b>Edit Mode</b><span>${note ? esc(note) : onMap() ? t ? `<em>${esc(t.replace(/^\w+: /, ''))}</em> Drag it, or press the Arrow Keys to move it by 1 pixel (hold Shift for 10).` : 'Click a Name or an Icon to select it. Right-click any Text to change it.' : 'Right-click any Text to change it.'}</span>
    ${moved ? '<button data-edit="reset">Reset This One</button>' : ''}<button data-edit="undo" ${canUndo() ? '' : 'disabled'} title="Ctrl + Z">Undo</button><button data-edit="all">${n === 1 ? '1 Change' : `${n} Changes`}</button><button data-edit="done" class="on">Done</button>`;
  if (bar.dataset.html !== html) bar.innerHTML = bar.dataset.html = html;
}
bar.onclick = e => {
  const what = e.target.closest('[data-edit]')?.dataset.edit; note = '';
  if (what === 'reset') change('spots', map.chosenKey()); else if (what === 'undo') undo(); else if (what === 'all') showAll(); else if (what === 'done') return setEdit(false);
  drawBar();
};
map.choiceHandler(() => { note = ''; drawBar(); });
onEdit(what => { if (what === 'texts') watchTexts(); drawBar(); const l = $('#editlist'); if (l) l.innerHTML = listOfChanges(); });
onFail(e => { note = `That could not be saved: ${e.message}`; drawBar(); });

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
document.addEventListener('keydown', e => {
  if (!on || box || $('dialog[open]') || e.target.closest?.('input, textarea, select')) return;
  const a = ARROWS[e.key], n = e.shiftKey ? 10 : 1;
  if (a && !e.altKey && !e.ctrlKey && onMap() && map.nudge(a[0] * n, a[1] * n)) { /* moved */ }
  else if (e.key === 'z' && e.ctrlKey) { undo(); drawBar(); }
  else if (e.key === 'Escape' && map.chosenKey()) map.letGo();
  else return;
  e.preventDefault(); e.stopPropagation();
}, true);

// ---------------------------------------------------------------- changing a text
const LETTERS = /[a-z]/i;
function textUnder(e) { // -> { first: the text as the app wrote it, now, key, one: what it belongs to } or nothing
  const t = e.target; if (!t.closest || t.closest('.asis, .editbox, textarea')) return null;
  if (t.id === 'map') { const s = map.nameAt(e.offsetX, e.offsetY); return s ? { first: s } : null; }
  const q = t.closest('.q'); if (q) return q.dataset.q ? { first: q.dataset.q } : null;
  const s = t.closest('[data-say]'), i = s && S.G.items[s.dataset.say];
  const r = t.closest('dl')?.dataset.of, d = r && (t.closest('dd[data-row]') || t.closest('dt')?.nextElementSibling)?.dataset.row, of = d && S.G.items[r];
  if (of) { const key = rowKey(of, d), first = plainRow(of, d); return { key, first, now: ownText(key) ?? (first.includes('\n') ? first : said(first)), one: `\u201c${d}\u201d of ${of.name}`, both: ['Damage', 'Restores HP', 'Restores MP', 'Special'].includes(d) && first !== 'None' && !first.includes('\n') }; }
  if (i && moveFor(i)) { const l = doing(moveFor(i)), first = l.map(([w, st]) => [w, st.join(', ')].filter(Boolean).join(' ')).join('\n'), both = l.length === 1 && !l[0][1].length, now = plainEffect(i); return { key: 'effect:' + i.id, first, now: both && now === first ? said(first) : now, one: `Effect of ${i.name}`, both }; }
  const at = document.caretPositionFromPoint?.(e.clientX, e.clientY), near = at ? at.offsetNode : document.caretRangeFromPoint?.(e.clientX, e.clientY)?.startContainer;
  const own = [...t.childNodes].filter(n => n.nodeType === 3 && LETTERS.test(n.data)), node = near?.nodeType === 3 && t.contains(near) && LETTERS.test(near.data) ? near : own.length === 1 ? own[0] : null;
  const tip = t.closest('[title]'), hover = tip && !t.closest('#editbar') ? firstAttr(tip, 'title') : null;
  const input = t.matches('[placeholder]') ? firstAttr(t, 'placeholder') : null;
  if (!node && !hover && !input) return null;
  return { first: node ? firstText(node).trim() : input, hover };
}
const field = (name, label, first, now) => `<label>${label}<textarea name="${name}" rows="1" spellcheck="false">${esc(now)}</textarea></label>${now === first ? '' : `<p class="dim">At First: ${esc(first)}</p>`}`;
function openBox(w, x, y, home) {
  closeBox(); box = document.createElement('div'); box.className = 'pop editbox asis';
  const now = w.now ?? (w.first && said(w.first)), hover = w.hover && said(w.hover); // both: the same words may stand on other pages too
  box.innerHTML = `<h3>${w.one ? esc(w.one) : 'Change This Text'}</h3>${w.first ? field('text', w.hover ? 'Text' : '', w.first, now) : ''}${w.hover ? field('hover', 'Text When You Hover Over It', w.hover, hover) : ''}
    ${w.both ? `<fieldset><label><input type="radio" name="where" value="one" checked> Only Here</label><label><input type="radio" name="where" value="all"> Everywhere It Says \u201c${esc(w.first)}\u201d</label></fieldset>` : `<p class="dim">${w.one ? 'It changes only here.' : 'It changes everywhere this text appears. Numbers stay up to date by themselves.'}</p>`}
    <p class="dim">Enter saves it, Shift + Enter starts a new line.</p>
    <menu><button type="button" class="btn" data-do="first" ${(w.first && now !== w.first) || (w.hover && hover !== w.hover) ? '' : 'hidden'}>Back to the Original</button><button type="button" class="btn" data-do="no">Cancel</button><button type="button" class="btn main" data-do="save">Save</button></menu>`;
  (home || document.body).append(box);
  const areas = [...box.querySelectorAll('textarea')], grow = a => { a.style.height = 'auto'; a.style.height = a.scrollHeight + 2 + 'px'; }; areas.forEach(a => { grow(a); a.oninput = () => grow(a); });
  const r = box.getBoundingClientRect(), z = r.width / box.offsetWidth || 1;
  box.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) / z + 'px'; box.style.top = Math.max(8, Math.min(y + 8, innerHeight - r.height - 8)) / z + 'px';
  areas[0]?.focus(); areas[0]?.select();
  const keep = (first, key, wanted, whole) => { const v = wanted.trim(); if (!first || !v) return; change('texts', key, v === first ? undefined : whole ? v : pattern(first, v)); };
  const save = () => {
    const t = box.querySelector('[name=text]'), h = box.querySelector('[name=hover]'), every = !w.key || box.querySelector('[value=all]')?.checked;
    if (t && every && w.key) change('texts', w.key); // the same for all of them, so this one has no words of its own any more
    if (t) keep(w.first, every ? keyOf(w.first) : w.key, t.value, !every); if (h) keep(w.hover, keyOf(w.hover), h.value); closeBox();
  };
  box.onclick = e => { const d = e.target.closest('[data-do]')?.dataset.do; if (d === 'save') save(); else if (d === 'no') closeBox(); else if (d === 'first') { if (w.key && ownText(w.key) != null) change('texts', w.key); else if (w.first) change('texts', keyOf(w.first)); if (w.hover) change('texts', keyOf(w.hover)); closeBox(); } };
  box.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches('textarea')) { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.preventDefault(); closeBox(); } };
}
function closeBox() { box?.remove(); box = null; }
document.addEventListener('contextmenu', e => {
  if (!on) return; if (e.target.closest?.('.editbox')) return;
  e.preventDefault(); const w = textUnder(e); if (w) openBox(w, e.clientX, e.clientY, e.target.closest('dialog'));
}, true);
document.addEventListener('pointerdown', e => { if (box && !box.contains(e.target)) closeBox(); }, true);

// ---------------------------------------------------------------- its page in the options
const plain = v => String(v).replace(/\{\d+\}/g, '#');
export function listOfChanges() {
  const { texts, spots } = edits(), rows = [
    ...Object.entries(texts).map(([k, v]) => { const i = k.startsWith('effect:') && S.G.items[k.slice(7)], [, at, row] = k.match(/^row:([^:]+):(.+)$/) || []; return ['texts', k, i ? `Effect of ${i.name}` : S.G.items[at] ? `\u201c${row}\u201d of ${S.G.items[at].name}` : `Text: ${k}`, plain(v)]; }),
    ...Object.keys(spots).map(k => ['spots', k, map.titleOfKey(k), 'Moved']) ];
  if (!rows.length) return '<li class="none">Nothing Changed Yet</li>';
  return rows.reverse().map(([what, k, name, now]) => `<li>${what === 'spots' ? `<button type="button" class="link" data-place="${esc(k)}" title="Show on Map">${esc(name)}</button>` : `<span>${esc(name)}</span>`}<b>${esc(now)}</b><button type="button" class="btn" data-back="${what}|${esc(k)}">Undo</button></li>`).join('');
}
export const editPage = () => `<p>Edit Mode lets you change the app yourself: where Names and Icons stand on the map, and what every Text says. Your changes are saved right away and count for every playthrough.</p>
  <p><button type="button" class="btn main" data-editmode>${on ? 'Stop Edit Mode' : 'Start Edit Mode'}</button></p>
  <h3>On the Map</h3><p>Click a Name or an Icon to select it. Drag it with the mouse, or press the Arrow Keys to move it by 1 pixel. Hold a key to keep it moving, and hold Shift to move it by 10 pixels.</p><p>The line shows the middle of the area. It turns gold when the Name is exactly centered.</p>
  <h3>Texts</h3><p>Right-click any Text to change it, also Names on the map, the (?) and the Effect of an Item, Magick or Technick.</p><p>The Effect in the list and every row on the page on the right have texts of their own. Changing one of them leaves the others as they are.</p>
  <h3>Your Changes</h3><ul class="changes asis" id="editlist">${listOfChanges()}</ul>
  <p class="row"><button type="button" class="btn" data-undoall ${howMany() ? '' : 'hidden'}>Undo All of Them</button></p>`;
export function usePage(root, close, toMap) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-editmode], [data-undoall], [data-back], [data-place]'); if (!b) return;
    if (b.dataset.place) { close(); if (!on) setEdit(true); toMap(); return map.goKey(b.dataset.place); }
    if (b.matches('[data-editmode]')) { setEdit(!on); return close(); }
    if (b.matches('[data-back]')) { const [what, ...k] = b.dataset.back.split('|'); return change(what, k.join('|')); }
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really Undo All of Them?'; return; }
    undoAll(); b.hidden = true;
  });
}
export function startEdit(all) { // once the app is there
  showAll = all; watchTexts();
  let was = ''; try { was = sessionStorage.edit; } catch { /* off */ } if (was) setEdit(true);
}
export const refreshBar = () => { if (on) drawBar(); };
export { watchTexts };
