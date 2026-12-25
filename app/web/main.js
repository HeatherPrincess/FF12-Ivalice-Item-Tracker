import { S, randomized, init, looking, onChange, patch, changeRun, runName, had, visited, drawnAs, oneEach, met, isDone, chestsOf, chestKey, chestOpened, status, stock, setting, bosses, request, esc } from './store.js';
import * as map from './map.js';
import { open, render, showing, ask, glance, settle, whenOpened, pageKey } from './panel.js';
import { trail, trailNow, freshArrows } from './trail.js';
import { renderItems, selectCat, catOf, setWords, setType, setState, sortBy } from './items.js';
import { GOALS, goals, objective, ownObjective } from './goals.js';
import { renderBosses, toggleBeaten } from './bosses.js';
import { renderEnemies } from './enemies.js';
import { renderShops } from './shops.js';
import { renderBoards, point, recall } from './boards.js';
import { renderHints } from './hints.js';
import { renderProgress, showGroup, shownGroup, findCurrent } from './progress.js';
import { renderCorner } from './loot.js';
import { renderHoard } from './hoard.js';
import { renderLog, showLog } from './log.js';
import { renderLeft } from './left.js';
import { renderLuck } from './luck.js';
import { change, question, refreshTicks, everySwitch, tick, isOn } from './switches.js';
import { arrange, infoPage, streamPage, halves } from './arrange.js';
import { hasHints, waiting, showMoogles } from './told.js';
import { members } from './members.js';
import { infoHtml, infoFlow } from './info.js';
import { trip, setTrip, nextStep, nextText, entered, lengthOf } from './travel.js';
import { icon } from './icons.js';
import { socials } from './socials.js';
import { reportPage, useReport, notesPage } from './report.js';
import { comboBox, useCombos, stopRecording, recording } from './keys.js';
import { hint } from './side.js';
import { editPage, usePage, startEdit, refreshBar, watchTexts } from './edit.js';
import { checkTitle, bossKnown, bossName, playTime, spent, inSave, dayOf, BOSS_KIND, halted, nounOf } from './words.js';

const $ = s => document.querySelector(s);
let view = 'map', foes = 'foes'; // foes: which part of the Enemies tab was open last, foes or bosses
const fail = e => { if (looking()) say(`You are only looking at ${runName(S.run)}, so nothing in it changes. To change it, continue tracking under it in Options, under Playthroughs.`); else $('#help').textContent = 'That could not be saved: ' + e.message; };
const save = (...c) => patch(...c).catch(fail);

function setView(v) {
  const back = v === 'boards' && view !== v;
  view = v; if (v === 'bosses' || v === 'foes') foes = v;
  document.body.dataset.view = v;
  for (const [k, id] of [['map', '#map-view'], ['progress', '#progress-view'], ['items', '#item-view'], ['boards', '#board-view'], ['loot', '#loot-view'], ['shops', '#shop-view'], ['foes', '#foe-view'], ['bosses', '#boss-view'], ['left', '#left-view'], ['luck', '#luck-view'], ['hints', '#hint-view']]) $(id).hidden = v !== k;
  const tab = v === 'bosses' ? 'foes' : v;
  document.querySelectorAll('.tabs button').forEach(b => { b.toggleAttribute('data-on', b.dataset.view === tab); b.setAttribute('aria-pressed', b.dataset.view === tab); });
  drawView();
  if (back) recall();
  if (v === 'map') catchUp();
  turned = true; help(); refreshBar(); remember();
}
const drawView = () => ({ map: map.redraw, progress: renderProgress, items: renderItems, boards: renderBoards, loot: renderLog, shops: renderShops, foes: renderEnemies, bosses: renderBosses, left: renderLeft, luck: renderLuck, hints: renderHints })[view]();
const HELP = { map: 'Drag to move, scroll to zoom. Click a region, an area or a marker to see what it is.', progress: 'Shows what you can do and what is still needed, never where a hidden item is. Click a line for the details.', loot: 'Everything that happens in the game is added here by itself. The buttons on top choose what you see, and Numbers can show each character alone.', items: 'Click an item for details. Click a column title to sort by it, hover over it to see what it means.',
  boards: 'Bright squares are learned, outlined ones can be learned next. Drag to move, click a square for what it gives and the cheapest way to it.',
  shops: 'Talk to a merchant in the game and they are checked off here. Click one for everything they sell.',
  foes: 'Pick a place on the left, or narrow the list by level. Click a column title to sort by it.', bosses: 'Bosses are ticked off by themselves while the game is running. Click one for its place, stats and reward.',
  left: 'What you came close to but never had, the best first. Click a line to see the place.',
  luck: 'What the game has in store for you next. One step is one random number; everything that happens uses up some.',
  hints: 'Click a Hint to see the place. Things are ticked off by themselves when you get them; click a circle to do it by hand.' };
const help = () => { $('#help').textContent = S.problem || (S.online ? HELP[view] : 'The app was closed. Start it again to continue.'); };

// ---------------------------------------------------------------- back and forward: every page that was opened, together with the tab and the part of the map it was seen on
let going = false, due = false, byApp = false; // byApp: a page the player did not open themselves
const scene = () => { const { kind, id } = showing(); return { view, kind, id, group: shownGroup(), picked: map.chosen() }; };
const sceneKey = s => [s.view, pageKey(s), s.view === 'progress' ? s.group : ''].join('|');
const narrow = matchMedia('(max-width: 760px)'); // the page stands below the map or the list then: the window scrolls to what a click has opened
let turned = false; // whether that click was about the map or a list
function remember() { // once for everything that one click does
  if (going || due) return;
  due = true; queueMicrotask(() => {
    const auto = byApp, up = turned, was = trailNow(); due = byApp = turned = false;
    if (showing().glance) return;
    noteScene(auto);
    if (narrow.matches && was && !auto && (up || pageKey(was) !== pageKey(trailNow()))) $(up ? 'main > section:not([hidden])' : '#panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
}
function noteScene(auto) {
  const s = scene(), was = trailNow();
  if (was && sceneKey(was) === sceneKey(s)) { if (!auto) was.auto = false; was.picked = s.picked; }
  else {
    if (was) was.map = map.where();
    trail.list.splice(trail.at + 1, Infinity, Object.assign(s, { auto, top: 0 }));
    if (trail.list.length > 100) trail.list.shift();
    trail.at = trail.list.length - 1;
  }
  freshArrows($('#panel'));
}
function revisit(k, still) { // still: the map stays where it is
  const s = trail.list[k], was = trailNow(); if (!s) return;
  if (was) was.map = map.where();
  going = true; trail.at = k;
  if (s.view === 'progress' && s.group !== shownGroup()) showGroup(s.group);
  open(s.kind, s.id); $('#panel').scrollTop = s.top;
  if (s.view !== view) setView(s.view); else if (view !== 'map') drawView();
  if (!still) map.goBack(s.picked, s.map);
  going = false; if (!still) s.auto = false;
}
const step = n => { if (!dialog.open && trail.list[trail.at + n]) { hideMenu(); hideResults(); revisit(trail.at + n); } };
whenOpened(remember);
$('#panel').addEventListener('scroll', () => { const s = trailNow(); if (s && !showing().glance && pageKey(s) === pageKey(showing())) s.top = $('#panel').scrollTop; }, { passive: true });
$('#panel').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) step(+b.dataset.step); });
for (const what of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick']) addEventListener(what, e => { // the two buttons at the side of a mouse
  if (e.button !== 3 && e.button !== 4) return;
  e.preventDefault(); if (what === 'mouseup') step(e.button === 3 ? -1 : 1);
}, { capture: true });
document.addEventListener('keydown', e => { if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1); } });

function go(kind, id) {
  if (kind === 'bar') { setView('map'); const d = map.goBar(id); if (d) return open('dot', d); kind = 'area'; } // the sign of a closed way inside an area
  if (kind === 'home') map.clearPick();
  if (kind === 'item' && view === 'items') { selectCatIf(id); }
  open(kind, id);
  if (view === 'map') {
    if (kind === 'region') map.goRegion(+id);
    if (kind === 'area') map.goArea(id);
    if (kind === 'chest') showChest(id);
  } else drawView();
}
function selectCatIf(id) { const k = catOf(id); if (k >= 0 && document.querySelector('#cats [aria-current]')?.dataset.cat !== String(k)) selectCat(k); }

const chestDot = id => { const [a, i] = id.split(':'); return map.findDot(d => d.kind === 'chest' && d.area === a && d.i === +i); };
function showChest(id) { const d = chestDot(id); if (d) map.goDot(d); else map.goArea(id.split(':')[0]); }
function focusCheck(id) {
  const c = S.G.checkById[id];
  setView('map');
  const d = map.findDot(d => d.check?.id === id || d.npc?.rewards?.includes(id)) || c.spot && map.findDot(d => d.door === c.spot.area);
  if (d) map.goDot(d); else if (c.spot) map.goArea(c.spot.area); else map.goRegion(c.place);
}
function focusFight(id) {
  const b = S.G.bosses.find(x => x.id === id), names = b.units.map(u => u.name);
  setView('map');
  const d = map.findDot(d => d.kind === 'mark' && d.area === b.area && d.check.id === b.check) || map.findDot(d => d.kind === 'foe' && d.area === b.area && d.units.some(u => names.includes(u.name)));
  if (d) map.goDot(d); else map.goArea(b.area);
  open('boss', id);
}

const ACT = {
  visit: a => save([visited(a) ? 'remove' : 'add', 'areas', a]),
  met: i => save([met(i) ? 'remove' : 'add', 'met', i]),
  done: c => save([isDone({ id: c }) ? 'remove' : 'add', 'checks', c]),
  chest: s => { const [a, i] = s.split(':'), c = chestsOf(a)[i], k = chestKey(a, c); return chestOpened(a, c) ? save(['unset', 'chests', k]) : save(['set', 'chests', k, true]); },
  have: id => had(id) ? save(['unset', 'items', id], ['unset', 'most', id]) : save(['set', 'items', id, 1]),
  more: id => save(['set', 'items', id, had(id) + 1]),
  less: id => save(['set', 'items', id, Math.max(1, had(id) - 1)], ['unset', 'most', id]),
  reveal: k => save(['add', 'revealed', k]),
  hide: k => save(['remove', 'revealed', k]),
  focus: a => { setView('map'); map.goArea(a); open('area', a); },
  zone: r => { setView('map'); map.goRegion(+r); },
  spot: id => focusCheck(id),
  hoard: id => { setView('map'); showChest(id); open('chest', id); },
  told: k => save([S.P.told.includes(k) ? 'remove' : 'add', 'told', k]),
  view: v => setView(v),
  fold: k => save(['set', 'settings', k, !setting(k, false)]),
  log: v => { showLog(v); setView('loot'); },
  want: i => save([S.P.wanted?.includes(i) ? 'remove' : 'add', 'wanted', i]),
  group: k => { showGroup(k); setView('progress'); findCurrent(); },
  ask: k => ask(k),
  moogle: a => { setView('map'); const d = map.findDot(d => d.area === a && d.npc?.hints); if (d) { map.goDot(d); open('dot', d); } else go('area', a); },
  run: s => { const [what, id] = s.split(':'); return changeRun(what, id).catch(fail); },
  runs: () => { page = 'save'; options(); },
  goals: () => { page = 'goals'; options(); },
  shows: () => { page = 'shows'; options(); },
  beat: id => toggleBeaten(id).catch(fail),
  fight: id => focusFight(id),
  focusshop: i => { setView('map'); const d = map.findDot(d => d.npc?.shop === +i) || map.findDot(d => d.door && S.G.areas[d.door].npcs.some(n => n.shop === +i)); if (d) map.goDot(d); },
  route: s => { // show the way to a place on the map, or stop doing that
    if (!s) { setTrip(null); } else { const [a, p, key] = s.split('|'), { kind, id } = showing(); setTrip(a, p ? p.split(',').map(Number) : null, { title: titleOfPage(), page: { kind, id }, key }); if (view !== 'map') setView('map'); map.goTrip(); }
    tripBar(); map.redraw(); render();
  },
  board: s => { const [c, id] = s.split(':'); if (point(c, id)) setView('boards'); },
  boardsize: k => save(['set', 'settings', 'boardSize', k]),
  stock: (i, e) => itemMenu(i, e.clientX, e.clientY),
};
document.addEventListener('click', e => {
  const go_ = e.target.closest('[data-go]'), act = e.target.closest('[data-act]'), row = e.target.closest('#list [data-item]'), cat = e.target.closest('[data-cat]'), type = e.target.closest('[data-type]'), state = e.target.closest('[data-state]'), title = e.target.closest('#titles [data-by]'), tab = e.target.closest('.tabs [data-view]'), part = e.target.closest('.views [data-view]');
  if (!e.target.closest('#menu') && !act) hideMenu();
  if (part) return setView(part.dataset.view);
  if (tab) return setView(tab.dataset.view === 'foes' ? foes : tab.dataset.view);
  if (cat) return selectCat(+cat.dataset.cat);
  if (type) return setType(type.dataset.type);
  if (state) return setState(state.dataset.state);
  if (title) return sortBy(title.dataset.by);
  if (act) { const s = act.dataset.act, k = s.indexOf(':'); if (act.closest('.sure')) ask(''); return ACT[s.slice(0, k)](s.slice(k + 1), e); }
  if (go_) { const s = go_.dataset.go, k = s.indexOf(':'); hideResults(); return go(s.slice(0, k), s.slice(k + 1)); }
  if (row) return go('item', row.dataset.item);
});
document.addEventListener('change', e => {
  if (e.target.dataset.note) save(['set', 'notes', e.target.dataset.note, e.target.value.slice(0, 2000)]);
  const b = e.target, k = b.dataset.switch; if (!k) return;
  const flip = () => save(...change(k, b.checked)).then(() => { refreshTicks(document); if (k === 'hours' && dialog.open) options(); }); // the same checkbox may stand somewhere else as well
  if (!b.checked || !question(k)) return void flip();
  b.checked = false; // only the second click counts
  askAt(b.closest('label'), question(k), 'Yes, Show It', () => { b.checked = true; flip(); });
});
// a question right below something, for what must not happen by accident; without a yes it only says something
let asked = null, near = document.body;
document.addEventListener('pointerdown', e => { near = e.target; }, true);
const say = text => askAt(near.isConnected ? near : document.activeElement, text);
function askAt(el, text, yes, then) {
  asked?.remove();
  const p = asked = document.createElement('div'), r = el.getBoundingClientRect(), z = ZOOM[setting('text', 'medium')] || 1.12;
  p.className = 'sure pop'; p.setAttribute('role', 'alertdialog'); p.setAttribute('aria-label', text);
  p.innerHTML = `<b>${esc(text)}</b><span><button type="button" class="btn">${yes ? 'No' : 'All Right'}</button>${yes ? ` <button type="button" class="btn">${esc(yes)}</button>` : ''}</span>`;
  (dialog.open ? dialog : document.body).append(p);
  p.style.left = Math.max(8, Math.min(r.left, innerWidth - p.getBoundingClientRect().width - 12)) / z + 'px';
  p.style.top = Math.min(r.bottom + 6, innerHeight - p.getBoundingClientRect().height - 12) / z + 'px';
  const [no, ok] = p.querySelectorAll('button'), close = () => { p.remove(); if (asked === p) asked = null; };
  no.onclick = close; if (ok) ok.onclick = () => { close(); then(); }; no.focus();
}
document.addEventListener('pointerdown', e => { if (asked && !asked.contains(e.target)) { asked.remove(); asked = null; } });
document.addEventListener('input', e => { if (e.target.id === 'narrow') setWords(e.target.value); });

// ---------------------------------------------------------------- pop-up pickers
const menu = $('#menu');
const hideMenu = () => { menu.hidden = true; };
function picker(title, options, onPick, x, y) { // options: [value, label html, search text, picked]
  const draw = w => { menu.querySelector('ul').innerHTML = options().filter(o => w.every(q => o[2].toLowerCase().includes(q))).slice(0, 120).map(o => `<li><button data-v="${esc(o[0])}" ${o[3] ? 'aria-pressed="true"' : ''}>${o[1]}</button></li>`).join('') || '<li class="empty">Nothing matches.</li>'; };
  menu.innerHTML = `<h3>${esc(title)}</h3><input type="search" placeholder="Type to Narrow" aria-label="Narrow the Choices"><ul></ul>`;
  menu.hidden = false;
  const box = menu.querySelector('input'), words = () => box.value.toLowerCase().split(/\s+/).filter(Boolean);
  draw([]);
  box.oninput = () => draw(words());
  menu.onclick = async e => { const b = e.target.closest('[data-v]'); if (b) { e.stopPropagation(); await onPick(b.dataset.v); if (!menu.hidden) draw(words()); } };
  const z = ZOOM[setting('text', 'medium')] || 1.12, r = menu.getBoundingClientRect(); // the menu itself is enlarged by the text size
  menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) / z + 'px';
  menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) / z + 'px';
  box.focus();
}
function itemMenu(i, x, y) {
  picker(`Sold by ${S.G.shops[i].name}`, () => Object.values(S.G.items).filter(q => !['Key', 'Esper', 'Loot', 'Board'].includes(q.cat)).map(q => [q.id, `${icon(q, 20)}<b>${esc(q.name)}</b>`, q.name, stock(+i).now.includes(q.id)]),
    v => { const on = S.P.shopSeen[i] || []; return save(['set', 'shopSeen', i, on.includes(v) ? on.filter(q => q !== v) : [...on, v]]); }, x, y);
}

// ---------------------------------------------------------------- search
const box = $('#search'), results = $('#results');
const hideResults = () => { results.hidden = true; };
function search() {
  const q = box.value.trim().toLowerCase();
  if (q.length < 2) return hideResults();
  const score = n => { const s = n.toLowerCase(), k = s.indexOf(q); return k < 0 ? 0 : k === 0 ? 3 : s[k - 1] === ' ' ? 2 : 1; };
  const take = (l, name, n) => l.map(x => [score(name(x)), x]).filter(x => x[0]).sort((a, b) => b[0] - a[0] || name(a[1]).length - name(b[1]).length).slice(0, n).map(x => x[1]);
  const { G } = S, out = [];
  const row = (go_, ic, name, sub) => out.push(`<li><button data-go="${go_}">${ic}<span>${esc(name)}</span><em>${esc(sub)}</em></button></li>`);
  for (const i of take(Object.values(G.items), i => i.name, 7)) row('item:' + i.id, icon(i, 22), i.name, i.cat === 'Key' || i.cat === 'Map' ? 'Key Item' : i.stats?.type || (i.cat === 'Ability' ? (i.id[0] === '3' ? 'Magick' : 'Technick') : i.cat));
  for (const c of take(G.checks, checkTitle, 5)) row('check:' + c.id, '<i class="star"></i>', checkTitle(c), c.area);
  for (const r of take(G.regions, r => r.name, 3)) row('region:' + r.id, '<i class="pin"></i>', r.name, 'Region');
  for (const a of take(Object.values(G.areas).filter(a => a.name && (a.region ?? a.inside) != null && (!G.versions[drawnAs(a.id)] || oneEach(a.id).includes(a.id))), a => a.name, 5)) row('area:' + a.id, '<i class="pin"></i>', a.name, G.regions[a.region ?? a.inside].name);
  for (const m of take(members(), m => `${m.title} (Party Members)`, 3)) row('member:' + m.slot, '<i class="star"></i>', m.title, 'Party');
  const names = new Set(); for (const a of S.P.areas) for (const f of G.areas[a]?.foes || []) for (const u of f.units) names.add(u.name);
  const fights = take(bosses().filter(bossKnown), bossName, 4); for (const b of fights) { row('boss:' + b.id, '<i class="foe"></i>', b.name, BOSS_KIND[b.kind]); names.delete(b.name); }
  for (const n of take([...names], n => n, 4)) row('foe:' + n, '<i class="foe"></i>', n, 'Enemy');
  for (const i of take(S.P.met.map(Number), i => G.shops[i].name, 3)) row('shop:' + i, '<i class="pin"></i>', G.shops[i].name, 'Merchant');
  results.innerHTML = out.length ? `<ul>${out.join('')}</ul>` : '<p class="empty">Nothing found. Enemies and merchants can be searched once you have met them.</p>';
  results.hidden = false;
}
box.addEventListener('input', search);
box.addEventListener('focus', search);
box.addEventListener('keydown', e => {
  if (e.key === 'Enter') results.querySelector('[data-go]')?.click();
  if (e.key === 'Escape') { box.value = ''; hideResults(); }
  if (e.key === 'ArrowDown') { e.preventDefault(); results.querySelector('button')?.focus(); }
});
results.addEventListener('keydown', e => {
  if (e.key === 'Escape') { hideResults(); box.focus(); }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  const l = [...results.querySelectorAll('button')], k = l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
  if (k < 0) box.focus(); else l[Math.min(k, l.length - 1)].focus();
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#find')) hideResults(); if (!e.target.closest('#menu')) hideMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') hideMenu(); if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); box.focus(); } });

// ---------------------------------------------------------------- options
const dialog = $('#dialog');
const MODES = [['openworld', 'Open World Randomizer', 'Go anywhere. Key Items decide what is open.'], ['classic', 'Another Randomizer', 'The normal story with shuffled items.'], ['vanilla', 'Original Game', 'Nothing is shuffled.']];
const ticks = (name, all, on) => `<div class="ticks">${all.map(([k, n]) => `<label><input type="checkbox" name="${name}" value="${k}" ${on.includes(k) ? 'checked' : ''}>${n}</label>`).join('')}</div>`;
const CHANGED = { equipment: 'item stats', shops: 'shops', licenses: 'licenses', prizes: 'rewards', bazaar: 'bazaar recipes' };
const LOOK = [['text', 'Text Size', 'medium', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'], ['huge', 'Very Large']]],
  ['map', 'Map Colors', 'game', [['game', 'Like the In-game Map'], ['dark', 'Dark']]], ['icons', 'Item Icons', 'game', [['game', 'From the Item Menus'], ['board', 'From the License Board']]],
  ['panelSide', 'Page with the Details', 'right', [['right', 'On the Right'], ['left', 'On the Left']]], ['windowsSide', 'Latest Loot and Treasure Loot', 'left', [['left', 'On the Left of the Map'], ['right', 'On the Right of the Map']]]];
const PAGES = [['game', 'Game'], ['look', 'Look'], ['shows', 'Show and Hide'], ['goals', 'Goals'], ['info', 'Info Bar'], ['pad', 'While You Play'], ['stream', 'Stream Overlay'], ['save', 'Playthroughs'], ['edit', 'Edit Mode'], ['about', 'About'], ['notes', 'Patch Notes'], ['bug', 'Report']];
const END_HELP = { openworld: 'Every Open World seed ends the same way: take the Strahl to Bahamut and win the last fight there. That takes the Writ of Transit and a Systems Access Key.',
  other: 'With \u201cFinish the game\u201d the overlay also counts the story bosses. If you play the Open World Randomizer, choose it under Game: then the app tracks the Key Items you need to win.' };
const HOURS = 'This is all the time you really played.\n\nThe clock in your save goes back when you are defeated and load it again. This one only goes up: what was lost still counts.\n\nWhat you play while the app is closed is added as soon as the app sees your save again.';
let page = 'game'; // the part of the options that was open last
function playthroughs() {
  const r = S.runs.find(x => x.id === S.run), back = esc(runName(S.tracked)), here = esc(r.name);
  const group = ([m, n]) => { const l = S.runs.filter(x => (x.mode || '') === m).sort((x, y) => y.played - x.played); return l.length ? `<optgroup label="${n}">${l.map(x => `<option value="${x.id}" ${x.id === S.run ? 'selected' : ''}>${esc(x.name)}${x.id === S.tracked && looking() ? ' (Being Tracked)' : ''}</option>`).join('')}</optgroup>` : ''; };
  const facts = [MODES.find(m => m[0] === r.mode)?.[1], !r.started && 'Nothing Noted Yet', r.checks && `${r.checks} Rewards`, r.beaten && `${r.beaten} Bosses`, r.played && 'Last Played ' + dayOf(r.played)].filter(Boolean).map(esc);
  if (isOn('hours') && playTime(spent(r))) facts.push(`<b>${playTime(spent(r))} Played</b>`, ...(inSave(r) ? [`${inSave(r)} in the Save`] : []));
  return `<h3>Playthrough</h3><select id="run" aria-label="Playthrough">${[...MODES, ['', 'Not Decided Yet']].map(group).join('')}</select>
    ${looking() ? `<div class="halt" role="alert"><p class="bad">${halted()}</p>
      <p>${S.soon ? 'This one is new and empty. Tracking starts here by itself with the next save you load or the next new game.' : `You can look around in ${here}. Nothing in it changes, and ${back} stays as you left it.`}</p>
      <div id="sure1"><p><b>Continue Tracking Under This ${nounOf()}?</b></p><p><button type="button" class="btn" id="yes1">Yes</button><button type="button" class="btn" data-run-do="look:${S.tracked}">No, Go Back to ${back}</button></p></div>
      <div id="sure2" hidden><p><b>Are You Sure?</b> From now on everything in your game is noted under ${here}. ${back} stays as it is now.</p><p><button type="button" class="btn" data-run-do="look:${S.tracked}">No, Go Back to ${back}</button><button type="button" class="btn danger" data-run-do="track:${S.run}">Yes, I Am Sure</button></p></div></div>` : ''}
    <p id="runfacts">${facts.join(' \u00b7 ')}</p>
    <label class="field"><span>Name</span><input type="text" data-run="${r.id}" value="${esc(r.own)}" placeholder="${here}" maxlength="60" spellcheck="false"></label>
    <div class="asks">${tick('hours')}${hint(HOURS)}</div>
    <p class="row"><button type="button" class="btn" data-run-do="new:">Start a New Playthrough</button><button type="button" class="btn danger" data-run-do="delete:${r.id}">Delete This One</button></p>
    <p class="dim">Each playthrough has its own checklist, Hints and notes. When you load a save or start a new game, the app opens the right one by itself. If you choose another one here, you only look at it: tracking stops until you go back or say that it is the right one. The game and its saves are never touched.</p>`;
}
// ---------------------------------------------------------------- the version, and who made what
let about = { version: '', by: '', page: '', links: [] }, fresh = null; // fresh: what GitHub said last
const out = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
function freshText() {
  if (!fresh) return '';
  return fresh.error ? esc(fresh.error) : fresh.newer ? `<b>Version ${esc(fresh.latest)} is there.</b> You have ${esc(about.version)}. ${out(fresh.url, 'Get It on GitHub')}` : `You have the newest version.`;
}
const aboutPage = () => `<h3>FF12 Ivalice Item Tracker ${esc(about.version)}</h3>${about.by ? `<p>Made by <b>${esc(about.by)}</b></p>` : ''}
    <p class="row">${about.page ? `<a class="btn" href="https://github.com/${esc(about.page)}" target="_blank" rel="noopener">Page on GitHub</a>` : ''}<button type="button" class="btn" id="fresh" ${about.page ? '' : 'disabled'}>Check for Updates</button></p>
    <p id="freshmsg" aria-live="polite">${about.page ? freshText() : 'The app has no page on GitHub yet. As soon as it is named in app/about.json, this button works.'}</p>
    ${about.page ? `<div class="ticks one">${tick('updates')}</div><p class="dim">It only asks GitHub for the newest version number. If there is a new one, a small dot appears next to Options, nothing else.</p>` : ''}
    ${socials(about.links)}
    <h3>Credits</h3><ul class="credits"><li>The rules of the Open World Randomizer, its list of rewards and its names for places come from ${out('https://github.com/Bartz24/FFModdingWPF', 'Bartz24\u2019s Randomizer')} (MIT License).</li>
    <li>The large item pictures come from the mod ${out('https://www.nexusmods.com/finalfantasy12/mods/312', 'High Quality Preview Icons')} by Filiperamos96.</li><li>The scripts of the game were read with the ${out('https://www.nexusmods.com/finalfantasy12/mods/124', 'FF12 VM Script Decompiler and Compiler')} by ffgriever.</li>
    <li>Final Fantasy XII: The Zodiac Age, its pictures and its texts belong to Square Enix. This is a fan project and has nothing to do with them.</li></ul>`;
async function checkFresh() {
  fresh = await request('/api/update').catch(() => ({ error: 'The app was updated. Close it and start it again, then try once more.' }));
  const m = $('#freshmsg'); if (m) m.innerHTML = freshText();
  const b = $('#options'); b.classList.toggle('news', !!fresh.newer); b.title = fresh.newer ? `Version ${fresh.latest} is there. See Options, under About` : '';
}
const hold = (sw, k, of) => `<div>${tick(sw)}<span>Hold for<input type="number" min="0" max="10" step="0.5" value="${setting(k, 0)}" data-hold="${k}" aria-label="Seconds to Hold the Button for ${of}">Seconds</span></div>`;
function options() {
  const P = S.P, first = !P.mode, info = S.seedInfo;
  const others = S.runs.length > 1, still = looking(), own = ownObjective();
  const game = [`${still ? `<p class="note">You are only looking at <b>${esc(runName(S.run))}</b>, so this page cannot be changed right now.</p>` : others ? `<p>For the playthrough <b>${esc(runName(S.run))}</b>:</p>` : ''}<div class="modes">${MODES.map(([v, n, t]) => `<label><input type="radio" name="mode" ${still ? 'disabled' : ''} value="${v}" ${(P.mode || 'openworld') === v ? 'checked' : ''}><b>${n}</b><span>${t}</span></label>`).join('')}</div>`,
    `<div id="seedbox"><h3>Randomizer Files</h3>
    <p>Shops, item stats and rewards are read from the running game by itself. For treasures and enemies the app needs the files your randomizer made. It looks in your game folder by itself. The folder stays hidden here, so this page is safe to show on stream.</p>
    <div id="folderbox" hidden><input name="folder" type="text" spellcheck="false" aria-label="Randomizer Files Folder" placeholder="Folder That Contains ps2data" value="${esc(P.seedFolder || '')}"></div>
    <p><button type="button" class="btn" id="pick" ${still ? 'hidden' : ''}>${P.seedFolder ? 'Show the Folder You Chose' : 'Choose Another Folder'}</button></p>
    <p id="seedmsg" class="${info.error ? 'bad' : ''}">${info.root || info.other ? (info.other ? 'Another seed is installed right now, or none. For this playthrough the app uses the copy it made: ' : 'Loaded: ') + esc(info.found.join(', ') || 'nothing usable') + '.' : esc(info.error || (info.unused ? `There is a seed in your game folder. ${first ? 'If you play that one, choose a randomizer above and click Begin.' : 'It gets a playthrough of its own as soon as you play it. If this one is it, choose a randomizer above and save.'}` : S.gameFolder ? 'No randomizer files in your game folder yet.' : ''))}</p></div>
    ${info.live && !info.unused ? `<p class="dim" id="gamesays">${info.changed.length ? `Your game differs from the original in: ${esc(info.changed.map(k => CHANGED[k]).join(', '))}.` : 'The shops, item stats and rewards in your game are the original ones.'}</p>` : ''}`];
  const look = `<div class="look">${LOOK.map(([k, n, std, opts]) => `<label><span>${n}</span><select name="${k}">${opts.map(([v, t]) => `<option value="${v}" ${setting(k, std) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div>`;
  const body = { game: halves(...game), look,
    shows: `<p>The same checkboxes as next to the lists and on the pages, all in one place. Changes apply right away.</p><div class="groups">${everySwitch()}</div>`,
    goals: halves(`<h3>Current Objective</h3><input name="own" type="text" maxlength="70" aria-label="Your Own Objective" placeholder="${esc(first ? '' : objective())}" value="${esc(own)}" ${still ? 'disabled' : ''} spellcheck="false">
    <p>Write anything you like here, for example \u201cFind the Zodiac Spear\u201d. If you leave it empty, the app names your next step by itself. It counts for this playthrough only.</p>`,
    `<h3>What You Are Going For</h3>${ticks('goal', GOALS, goals())}<p>The stream overlay counts these, and lists the Key Items to look for.</p><p id="endhelp"></p><p>Defeating all bosses includes the Espers. Clan bosses count once Montblanc has paid you.</p>`),
    info: first ? '' : infoPage(),
    pad: halves(`<p>Highlight an item in a shop or a menu of the game, or target an enemy, and press the button: its page opens here, so you never have to leave the game.</p>
    ${comboBox('lookButton', setting('lookButton', 'L2'))}${comboBox('lookKey', setting('lookKey', ''))}
    <p>If you chose several, hold them together. They still work as always in the game: the app only sees that you pressed them.</p>`,
    `<h3>What the Button Shows</h3><div class="holds">${hold('lookItem', 'holdItem', 'Items')}${hold('lookFoe', 'holdFoe', 'Enemies')}</div>
    <p>With 0 Seconds the page opens as soon as you press the button.${randomized() ? ' The Randomizer uses L2 too, to show the treasures left. If you set 2 Seconds here, a short press only shows the treasures, and holding it for 2 Seconds also opens the page here.' : ''}</p>
    <h3>Without a Button</h3><div class="ticks one">${tick('followItem')}${tick('followFoe')}</div>
    <h3>Try It</h3><p id="padmsg" aria-live="polite">${padText()}</p>`),
    stream: first ? '' : streamPage(),
    save: first ? '' : playthroughs(), edit: first ? '' : editPage(), about: aboutPage(), notes: notesPage(about), bug: reportPage(about) };
  dialog.className = first ? '' : 'parts';
  dialog.innerHTML = `<form method="dialog"><h2>${first ? 'How Are You Playing?' : 'Options'}</h2>
    ${first ? game.join('') + `<h3>Look</h3>${look}` : `<div class="sections"><nav aria-label="Parts of the Options">${PAGES.map(([k, n]) => `<button type="button" data-page="${k}">${n}</button>`).join('')}</nav>${PAGES.map(([k]) => `<div data-part="${k}">${body[k]}</div>`).join('')}</div>`}
    <menu><button class="btn main" value="ok">${first ? 'Begin' : 'Save'}</button>${first ? '' : '<button class="btn" value="cancel" formnovalidate>Cancel</button>'}</menu></form>`;
  const f = dialog.querySelector('form'), seedbox = f.querySelector('#seedbox'), ticked = n => [...f.querySelectorAll(`[name=${n}]:checked`)].map(b => b.value);
  const board = arrange(f, () => ({ settings: { ...board.chosen(), goals: ticked('goal') }, notes: { info: f.info.value.trim(), objective: f.own.value.trim() } }));
  const turn = k => { page = k; dialog.querySelectorAll('nav [data-page]').forEach(b => b.dataset.page === k ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); dialog.querySelectorAll('[data-part]').forEach(d => { d.hidden = d.dataset.part !== k; }); board.show(k); };
  if (!first) { turn(page); dialog.querySelector('.sections').onclick = e => { const b = e.target.closest('[data-page]'); if (b) turn(b.dataset.page); }; }
  const bug = f.querySelector('[data-part=bug]'); if (bug) useReport(bug);
  const own2 = f.querySelector('[data-part=edit]'); if (own2) usePage(own2, () => dialog.close(), () => setView('map'));
  const sync = () => {
    seedbox.hidden = f.mode.value === 'vanilla';
    const end = f.querySelector('#endhelp'); if (end) end.textContent = END_HELP[f.mode.value] || END_HELP.other;
  };
  f.querySelectorAll('[data-hold]').forEach(b => { b.onchange = () => { b.value = Math.min(Math.max(+b.value || 0, 0), 10); save(['set', 'settings', b.dataset.hold, +b.value]); }; });
  useCombos(f, (k, v) => save(['set', 'settings', k, v])); // at once, so it can be tried while this page is open
  f.querySelector('#pick').onclick = e => { e.target.hidden = true; f.querySelector('#folderbox').hidden = false; f.folder.focus(); };
  f.querySelectorAll('[name=mode]').forEach(r => { r.onchange = sync; }); sync();
  const upd = f.querySelector('#fresh'); if (upd) upd.onclick = async () => { upd.disabled = true; f.querySelector('#freshmsg').textContent = 'Asking GitHub\u2026'; await checkFresh(); upd.disabled = false; };
  const run = f.querySelector('#run'), doRun = async (what, id) => {
    try { await changeRun(what, id); } catch (e) { if (run) run.value = S.run; return /unknown change/.test(e.message) ? say('The app was updated. Close it and start it again, then you can choose here.') : fail(e); }
    open('home'); options();
  };
  if (run) {
    run.onchange = () => doRun('look', run.value);
    const name = f.querySelector('[data-run]'); name.onchange = () => changeRun('rename', name.dataset.run, name.value).then(() => { run.selectedOptions[0].textContent = runName(name.dataset.run); }).catch(fail);
    const yes = f.querySelector('#yes1'); if (yes) yes.onclick = () => { f.querySelector('#sure1').hidden = true; f.querySelector('#sure2').hidden = false; f.querySelector('#sure2 button').focus(); };
  }
  f.querySelectorAll('[data-run-do]').forEach(b => { b.onclick = () => {
    const [what, id] = b.dataset.runDo.split(':');
    if (what === 'delete' && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Really delete ${runName(id)}`; return; }
    doRun(what, id);
  }; });
  f.onsubmit = async e => {
    if (e.submitter?.value === 'cancel') return;
    e.preventDefault();
    const folder = f.mode.value === 'vanilla' ? '' : f.folder.value.trim().replace(/^"|"$/g, '');
    const words = f.own?.value.trim(), info = f.info?.value.trim(), chosen = board ? { ...board.chosen(), goals: ticked('goal') } : {};
    try { await patch(...(looking() ? [] : [['put', 'mode', f.mode.value], ['put', 'seedFolder', folder], ...(f.own ? [words ? ['set', 'notes', 'objective', words] : ['unset', 'notes', 'objective'], info ? ['set', 'notes', 'info', info] : ['unset', 'notes', 'info']] : [])]), ...[...LOOK.map(([k]) => [k, f[k].value]), ...Object.entries(chosen)].map(([k, v]) => ['set', 'settings', k, v])); } catch (err) { if (!first) turn('game'); f.querySelector('#seedmsg').textContent = err.message; return; }
    map.buildDots(); map.redraw();
    if (folder && S.seedInfo.error) { if (!first) turn('game'); const m = f.querySelector('#seedmsg'); m.className = 'bad'; m.textContent = S.seedInfo.error; return; }
    dialog.close('ok');
  };
  dialog.oncancel = e => { if (!S.P.mode || recording()) e.preventDefault(); };
  dialog.onclose = () => { stopRecording(); board?.close(); };
  if (!dialog.open) dialog.showModal();
}
$('#options').onclick = options;

// ---------------------------------------------------------------- map filters and status
const FILTERS = [['gift', 'Item Checks', 'star', 'People, quests and Hunts that can give you something'], ['shop', 'Merchants', 'coin'], ['chest', 'Treasures', 'gem', 'Treasures, and what lies on the ground'], ['foe', 'Enemies', 'foe'], ['crystal', 'Crystals', 'crystal', 'Save Crystals are blue. The orange ones can Teleport you as well'],
  ['strahl', 'Strahl Anchors', 'strahl', 'Where the Strahl lands'], ['road', 'Closed and Hidden Ways', 'closed', 'Ways that need something, and those that no map of the game shows'], ['people', 'Other People', 'dot']];
const WINDOWS = [['follow', 'Follow Me', 'me', 'The map moves along when you enter another place'], ['corner', 'Latest Loot', 'pin'], ['hoardbox', 'Treasure Loot', 'pin']];
function filters() { // one button; what it folds out stays there until the next click on it
  Object.assign(map.show, setting('mapShow', {}));
  const open = setting('mapMenu', false), row = (what, on, ic, name, tip = '') => `<button ${what} aria-pressed="${!!on}" ${tip ? `title="${esc(tip)}"` : ''}><i class="${ic}"></i><span>${name}</span></button>`;
  const html = `<div class="menu" ${open ? '' : 'hidden'}><h3>Show on the Map</h3>${FILTERS.map(([k, n, c, tip]) => row(`data-filter="${k}"`, map.show[k], c, n, tip)).join('')}${hasHints() ? row('data-moogles', showMoogles(), 'moogle', 'Hint Moogles') : ''}<h3>While You Play</h3>${WINDOWS.map(([k, n, c, tip]) => row(`data-turn="${k}"`, isOn(k), c, n, tip)).join('')}</div><button class="open" data-mapmenu aria-expanded="${open}"><i></i>Map Settings</button>`;
  const e = $('#filters'); if (e.dataset.html !== html) { const at = document.activeElement?.closest?.('#filters button'), k = at && [...e.querySelectorAll('button')].indexOf(at); e.innerHTML = html; e.dataset.html = html; if (at) e.querySelectorAll('button')[k]?.focus(); }
}
$('#filters').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.matches('[data-mapmenu]')) return save(['set', 'settings', 'mapMenu', !setting('mapMenu', false)]);
  if (b.matches('[data-moogles]')) return save(['set', 'settings', 'moogles', !showMoogles()]);
  if (b.dataset.turn) { const k = b.dataset.turn, on = !isOn(k); if (k === 'follow' && on) followed = null; return save(...change(k, on)).then(() => { refreshTicks(document); catchUp(); }); }
  if (b.dataset.filter) return save(['set', 'settings', 'mapShow', { ...map.show, [b.dataset.filter]: !map.show[b.dataset.filter] }]);
};
$('#live').onclick = () => go('home', '');
map.pickHandler(h => { if (!h) return open('home'); if (h.dot) open('dot', h.dot); else if (h.area) open('area', h.area); else open('region', h.region); });

// ---------------------------------------------------------------- what happens by itself while the game runs
let lastArea = null, lastShop = null, lastRun = null, lastSeed = null, followed = null, touched = 0;
for (const what of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(what, () => { touched = Date.now(); }, { capture: true, passive: true });
const reading = () => Date.now() - touched < 15000; // the player is busy with the app
// something was just found: its page is there for some seconds, then the one from before comes back. A click or a key keeps it
const GLANCE = 9000, FIRST = { Key: 0, Esper: 0, Weapon: 1, Armor: 1, Accessory: 1, Ability: 2 };
let queue = [], before = null, glancing, newest = null;
function peek() {
  clearTimeout(glancing);
  const now = showing(), id = queue.shift();
  if (before && !now.glance) { queue = []; before = null; return; } // the player went on
  if (id && (before || !reading())) { before ??= { ...now, top: $('#panel').scrollTop }; glance(id); glancing = setTimeout(peek, GLANCE); }
  else if (before) { const b = before; before = null; queue = []; byApp = !!trailNow()?.auto; open(b.kind, b.id); $('#panel').scrollTop = b.top; }
}
for (const what of ['pointerdown', 'keydown', 'wheel']) $('#panel').addEventListener(what, () => { if (showing().glance) { settle(); clearTimeout(glancing); queue = []; before = null; remember(); } }, { passive: true });
function news() {
  const l = S.P.finds, last = l[l.length - 1], mark = [S.run, l.length, last?.[2] || 0], was = newest; newest = mark;
  if (!was || was[0] !== mark[0] || mark[1] <= was[1] || !isOn('newitem') || looking()) return;
  const got = l.slice(was[1]).map((r, k) => [r, was[1] + k]).filter(([r, k]) => r[3] === '' && S.G.items[r[0]] && (isOn('newitemall') || had(r[0]) <= r[1] && !l.slice(0, k).some(x => x[0] === r[0] && x[3] !== 's')));
  const rank = i => FIRST[S.G.items[i].cat] ?? 3;
  queue = [...new Set([...queue, ...got.map(([r]) => r[0])])].sort((a, b) => rank(a) - rank(b)).slice(0, 6);
  if (queue.length && !before) peek();
}
function catchUp() { // the map goes where the player is, but only once for each place, so it can still be moved around freely
  const a = here(); if (!a || !isOn('follow') || view !== 'map' || followed === a.id) return;
  if (lastArea === null && showing().kind === 'home') map.goArea(a.id); else map.follow(a.id); // the first time it also comes closer
  followed = a.id;
}
const here = () => { const L = S.live.data; return L && Object.values(S.G.areas).find(e => e.mid === L.area); };
function merchant() { // the player has just talked to one
  const shop = S.live.data?.shop ?? null;
  if (shop === lastShop) return;
  lastShop = shop;
  if (shop != null && S.G.shops[shop] && isOn('shopswap')) { markPlace(); open('shop', shop); }
  else if (shop == null) goBackTo(isOn('shopback'));
}
// The page from before a merchant or the button in the game: it comes back once that is over, unless the player has gone on to something else here
let comeBack = null;
const markPlace = () => { const s = trailNow(); if (!s?.auto) comeBack = s; byApp = true; };
function goBackTo(wanted) {
  const to = comeBack, now = trailNow(), k = trail.list.indexOf(to); comeBack = null;
  if (!to || k < 0 || !wanted || !now || now === to) return;
  if (now.auto || ['item', 'shop', 'ware'].includes(now.kind) && !reading()) revisit(k, true);
}
// ---------------------------------------------------------------- the button in the game that looks something up
let pointed = null; // what the app was asked for last
function padText() {
  const w = pointed; if (S.live.state !== 'on') return 'Start the game and load a save. Then press the button while this page is open.';
  if (!w) return 'Go back to the game and press or hold the button while this page stays open. This text changes as soon as the app sees it.';
  return w.kind === 'item' ? `It works: the app saw <b>${esc(S.G.items[w.id].name)}</b> highlighted.` : w.kind === 'foe' ? `It works: the app saw that you target <b>${esc(foeOfWish(w)?.name || 'an enemy')}</b>.` : 'The app saw the button. Nothing it knows was highlighted or targeted at that moment.';
}
const areaOfWish = w => Object.values(S.G.areas).find(e => e.mid === w.area);
const foeOfWish = w => areaOfWish(w)?.foes.flatMap(f => f.units).find(u => u.u === w.u);
function pointAt(w) {
  if (w.kind !== 'over') { pointed = w; const m = $('#padmsg'); if (m) m.innerHTML = padText(); }
  if (looking()) return;
  if (w.kind === 'over') { // the menu was closed, or the enemy is gone. In a shop its page is what comes back
    if (S.live.data?.shop == null) return goBackTo(isOn('lookback'));
    const k = trail.list.findLastIndex((s, n) => n < trail.at && s.kind === 'shop' && +s.id === S.live.data.shop);
    return void (isOn('lookback') && trailNow()?.auto && k >= 0 && revisit(k, true));
  }
  if (!w.kind) return;
  markPlace();
  if (w.kind === 'item') return showItem(w.id);
  const u = w.kind === 'foe' && foeOfWish(w); if (!u) return;
  const a = areaOfWish(w).id, b = S.G.bosses.find(b => b.area === a && b.units?.some(x => x.u === u.u));
  open(...(b ? ['boss', b.id] : ['foe', `${u.name}@${a}`]));
}
const showItem = id => open('item', id);
async function listen() { // the app answers as soon as there is something
  for (let n = '';;) {
    try {
      const r = await fetch('/api/asked?after=' + n); if (!r.ok) throw 0;
      const w = await r.json(); if (n !== '' && w.n !== n && S.P) pointAt(w);
      n = w.n;
    } catch { await new Promise(r => setTimeout(r, 5000)); }
  }
}
// The tabs must never reach the search box in the middle, however large the text is and however many tabs there are
function fitTop() {
  const top = $('#top'), [left, right] = top.querySelectorAll('.tabs'), find = $('#find'), live = $('#live'), box = e => e.getBoundingClientRect();
  const end = nav => { const l = [...nav.children].filter(b => !b.hidden).at(-1); return box(l).right + (l.dataset.new ? 8 : 0); };
  if (innerWidth <= 760) { top.dataset.fit = 0; return; } // on a narrow screen they have rows of their own
  for (let n = 0; n < 8; n++) {
    top.dataset.fit = n;
    const side = top.querySelector('.right'), tight = n < 5 && box(live).width < Math.min(live.scrollWidth, 110);
    if (end(left) <= box(find).left - 8 && box(right).left >= box(find).right + 4 && side.scrollWidth <= side.clientWidth + 1 && !tight) return;
  }
}
new ResizeObserver(() => fitTop()).observe($('#top'));
document.fonts.ready.then(fitTop);
const titleOfPage = () => $('#panel h2')?.textContent || '';
function tripBar() { // where to go next, above the map
  const e = $('#trip'), n = nextStep(); e.hidden = !n; if (!n) return;
  const html = `<button class="to" data-tripgo title="Show the whole way, and the page you chose it on"><b>${esc(trip.title || 'Your Way')}</b><span>${esc(nextText(n))}</span></button>${n.route ? `<em>${lengthOf(n.route)} to Go</em>` : ''}<button class="x" data-act="route:" aria-label="Stop Showing the Way">&times;</button>`;
  if (e.innerHTML !== html) e.innerHTML = html;
}
$('#trip').addEventListener('click', e => { if (!e.target.closest('[data-tripgo]')) return; if (trip.page) open(trip.page.kind, trip.page.id); map.goTrip(); });
function info() { // the player's own line about this run
  const at = setting('infoPlace', 'bottom'), html = at === 'off' ? '' : infoHtml();
  for (const k of ['top', 'bottom']) { const e = $('#info-' + k); e.hidden = k !== at || !html; e.dataset.flow = infoFlow(k); if (!e.hidden && e.innerHTML !== html) e.innerHTML = html; }
}
for (const k of ['top', 'bottom']) $('#info-' + k).onclick = () => { page = 'info'; options(); };
let fitted = '';
const ZOOM = { small: 1, medium: 1.12, large: 1.26, huge: 1.42 };
onChange(() => {
  document.documentElement.style.setProperty('--zoom', ZOOM[setting('text', 'medium')] || 1.12);
  document.body.dataset.panel = setting('panelSide', 'right'); document.body.dataset.windows = setting('windowsSide', 'left');
  const L = S.live, a = here();
  if (lastRun !== null && (S.run !== lastRun || S.seedInfo.rev !== lastSeed)) { map.buildDots(); map.redraw(); if (S.run !== lastRun) { lastShop = L.data?.shop ?? null; comeBack = null; trail.list.length = 0; trail.at = -1; open('home'); if (dialog.open) options(); } }
  lastRun = S.run; lastSeed = S.seedInfo.rev;
  filters(); map.redraw();
  $('#live').className = !S.online ? 'gone' : halted() ? 'halted' : L.state;
  $('#live').textContent = !S.online ? 'App Closed' : halted() ? 'Tracking Stopped' : L.state === 'on' ? (a?.name || 'Playing') + (L.data.shop != null && S.G.shops[L.data.shop] ? `, ${S.G.shops[L.data.shop].name}` : '') : L.state === 'start' ? 'New Game' : L.state === 'menu' ? 'Load a Save' : 'Game Not Running';
  entered(a?.id);
  catchUp(); if (a) lastArea = a.id;
  merchant();
  news();
  const tab = document.querySelector('.tabs [data-view=hints]'); // only a seed with hints has them
  tab.hidden = !hasHints(); tab.dataset.new = waiting() || '';
  if (tab.hidden && view === 'hints') setView('map');
  const wide = [tab.hidden, tab.dataset.new, $('#live').textContent, setting('text', 'medium')].join('|');
  if (wide !== fitted) { fitted = wide; fitTop(); }
  render(); renderCorner(); renderHoard(); info(); tripBar();
  if (view !== 'map') drawView();
  help(); refreshBar(); watchTexts();
});

init().then(() => {
  map.buildDots(); filters(); setView('map'); open('home'); map.goHome();
  lastArea = followed = lastShop = null; catchUp(); lastArea = here()?.id ?? null; merchant();
  if (!S.P.mode) options();
  startEdit(() => { page = 'edit'; options(); });
  listen();
  fetch('/api/version').then(r => r.json()).then(a => { if (a.version) about = a; if (about.page && isOn('updates')) checkFresh(); });
}).catch(e => { document.body.innerHTML = `<p class="empty">${/shapes.json|copy from before/.test(e.message) ? 'The app was updated, but the copy from before is still running. Close this window and start the app again.' : `The app could not start. If it was updated just now, close this window and start it again.<br><small>${esc(e.message)}</small>`}</p>`; });
Object.assign(window, { tracker: { S, map, go, setView, status } });
