// The License Board tab: the boards of everybody in the party, with a name on every square, and the shortest way to the square one is looking for.
import { S, had, countNow, randomized, isRevealed, setting, esc } from './store.js';
import { party, everybody, LICENSE_HINT, PEOPLE, JOBS, jobName, jobTip, face } from './party.js';

const COLS = 24, root = document.getElementById('board-view'), nav = root.querySelector('.cats'), head = root.querySelector('.list-head'), pane = root.querySelector('.board-pane');
export const KINDS = [['arms', 'Weapons', [1, 2, 3]], ['armor', 'Armor', [4, 5, 6, 7]], ['acc', 'Accessories', [8]], ['magick', 'Magicks', [9, 10, 11, 12, 13]], ['tech', 'Technicks', [14]], ['plus', 'Augments', [15, 16, 17]], ['gambit', 'Gambits', [18, 30]], ['mist', 'Quickenings', [19]], ['esper', 'Espers', [20]]];
const kindOf = l => KINDS.find(k => k[2].includes(l.kind)) || KINDS[5], SINGLE = [19, 20]; // only one character can have these
const licenses = () => S.seed.licenses || S.G.licenses, squares = b => (S.seed.boards || S.G.boards)[b];
const known = () => !randomized() || !!S.seedInfo.root; // without the randomizer's files nobody can say what is on a board
const SIZES = [['whole', 'Whole Board'], ['names', 'With Names'], ['big', 'Bigger']];
let who = null, board = null, mark = null, words = '', drawn = ''; // the character (null: just a board), the board, the licence to point at
const BEAT = 750; let since = 0, beats = 0, still = 0; // the square that was asked for lights up this many times, one beat each, so that it catches the eye; since: when that began
function flash(n) {
  since = performance.now(); beats = n; clearTimeout(still);
  still = setTimeout(() => { beats = 0; pane.querySelector('.flash')?.classList.remove('flash'); }, n * BEAT); // or it would start over every time the tab is opened
}
const flashing = () => beats && performance.now() - since < beats * BEAT, inTime = () => `--ago:-${Math.round(performance.now() - since)}ms;--times:${beats};`;
export function recall() { // somebody comes back to the tab: once, so that they see what they had picked
  const s = pane.querySelector('[aria-current]'); if (mark == null || !s || flashing()) return;
  flash(1); s.setAttribute('style', inTime() + s.getAttribute('style').replace(/--(ago|times):[^;]*;/g, '')); s.classList.add('flash');
}

const fallback = () => { // somebody who is there and has a board
  const l = party();
  if (board != null && (who == null ? !randomized() || isRevealed('boards') : l.some(p => p.c === who && p.boards.includes(board)))) return;
  const p = l.find(p => p.boards.length); who = p?.c ?? null; board = p ? p.boards[0] : !randomized() ? 0 : null; mark = null;
};
const learnedBy = c => new Set(party().find(p => p.c === c)?.learned || []);
const takenBy = l => SINGLE.includes(l.kind) ? party().find(p => p.c !== who && p.learned.includes(l.id)) : null;
const near = q => [q % COLS && q - 1, q % COLS < COLS - 1 && q + 1, q - COLS, q + COLS].filter(n => n !== 0 && n !== false && n >= 0 || n === 0 && (q === 1 || q === COLS));

// the cheapest way to a square: the licences to learn, one after the other. null: there is none, or nobody has learned anything here
export function wayTo(c, b, id) {
  const at = new Map(squares(b)), mine = learnedBy(c), L = licenses(), goal = [...at].filter(([, l]) => l === id).map(x => x[0]);
  if (!goal.length || mine.has(id)) return null;
  const cost = new Map(), from = new Map(), open = [];
  for (const [q, l] of at) if (mine.has(l)) { cost.set(q, 0); open.push(q); }
  while (open.length) {
    open.sort((x, y) => cost.get(y) - cost.get(x));
    const q = open.pop();
    if (goal.includes(q)) { const l = []; for (let x = q; from.has(x); x = from.get(x)) l.unshift(at.get(x)); return { ids: l, lp: cost.get(q) }; }
    for (const n of near(q)) {
      const l = at.get(n); if (l == null || takenBy(L[l]) && l !== id) continue;
      const d = cost.get(q) + (mine.has(l) ? 0 : L[l].lp);
      if (d < (cost.get(n) ?? Infinity)) { if (!cost.has(n) || !open.includes(n)) open.push(n); cost.set(n, d); if (mine.has(l)) from.delete(n); else from.set(n, q); }
    }
  }
  return null;
}
export function point(c, id) { // open the board of a character with one square lit up
  const p = party().find(p => p.c === +c); if (!p?.boards.length) return false;
  const l = +id, has = b => squares(b).some(x => x[1] === l);
  who = p.c; words = ''; mark = id === '' || !p.boards.some(has) ? null : l; board = p.boards.find(b => mark != null && has(b)) ?? p.boards[0]; drawn = ''; if (mark != null) flash(3);
  return true;
}
export const pointed = () => mark;
export const boardWords = v => { words = v; drawn = ''; renderBoards(); };

const name = l => l.name, owned = i => i.id[0] === '1' ? countNow(i.id) : had(i.id);
function sentence(l) { // what it takes, above the board
  if (who == null) return `${name(l)}, ${l.lp} LP`;
  const n = PEOPLE[who], other = takenBy(l);
  if (learnedBy(who).has(l.id)) return `${n} has learned ${name(l)}.`;
  if (other) return `${PEOPLE[other.c]} has ${name(l)}, and only one character can have it.`;
  const w = wayTo(who, board, l.id);
  if (!w) return `${name(l)} takes ${l.lp} LP. No way to it is open yet.`;
  if (w.ids.length === 1) return `${n} can learn ${name(l)} right away for ${l.lp} LP.`;
  return `${n} needs ${w.lp} LP for ${name(l)}: ${w.ids.map(i => name(licenses()[i])).join(' \u2192 ')}`;
}
function draw() {
  const L = licenses(), at = new Map(squares(board)), mine = learnedBy(who), l = [...at.keys()], left = Math.min(...l.map(q => q % COLS)), top = Math.min(...l.map(q => q / COLS | 0)), wide = Math.max(...l.map(q => q % COLS)) - left + 1;
  const w = words.toLowerCase().split(/\s+/).filter(Boolean), text = x => [x.name, kindOf(x)[1], ...contents(x).map(i => i.name)].join('\n').toLowerCase(), steps = mark != null && who != null ? wayTo(who, board, mark)?.ids || [] : [], lit = flashing();
  pane.innerHTML = `<div class="board ${setting('boardSize', 'names')}" style="--cols:${wide}">${[...at].map(([q, id]) => {
    const x = L[id], got = mine.has(id), other = takenBy(x), next = !got && !other && near(q).some(n => at.has(n) && mine.has(at.get(n))), n = steps.indexOf(id), things = contents(x), kept = things.filter(owned), state = who == null ? 'plain' : got ? 'got' : other ? 'gone' : next ? 'next' : 'far';
    return `<button class="sq ${kindOf(x)[0]} ${state}${w.length && !w.every(t => text(x).includes(t)) ? ' dim' : ''}${n >= 0 && id !== mark ? ' step' : ''}${id === mark && lit ? ' flash' : ''}" data-go="license:${id}" ${id === mark ? 'aria-current="true"' : ''} style="${id === mark && lit ? inTime() : ''}grid-area:${(q / COLS | 0) - top + 1}/${q % COLS - left + 1}" title="${esc(`${x.name}, ${x.lp} LP${{ got: '. Learned', gone: `. ${other ? PEOPLE[other.c] : ''} has it`, next: '. Can be learned now' }[state] || ''}${kept.length ? `\nYou have: ${kept.map(i => i.name + (i.id[0] === '1' && owned(i) > 1 ? ` (${owned(i)})` : '')).join(', ')}` : ''}`)}"><span>${esc(x.name)}</span>${kept.length ? `<u>${things.length > 1 ? `${kept.length}/${things.length}` : '\u2713'}</u>` : ''}${n >= 0 && steps.length > 1 ? `<i>${n + 1}</i>` : ''}</button>`;
  }).join('')}</div>`;
}
// the things a license lets one use. Everything else has numbers of its own (a passive's 19 is not item 19)
const contents = l => l.contents.map(n => S.G.items[l.kind > 0 && l.kind < 9 ? n.toString(16).toUpperCase().padStart(4, '0') : l.kind < 15 ? spells().get(n) : '']).filter(Boolean);
let byAct = null; const spells = () => byAct ??= new Map(Object.values(S.G.items).filter(i => i.act != null).map(i => [i.act, i.id]));

export function renderBoards() {
  if (!S.P) return;
  fallback();
  const all = !randomized() || isRevealed('boards'), l = party();
  nav.innerHTML = l.map(p => `<h4>${face({ c: p.c, state: 'now', name: PEOPLE[p.c], jobs: [] }, 28)}${PEOPLE[p.c]}</h4>` + (p.boards.map(b => `<button data-board="${p.c}:${b}" ${p.c === who && b === board ? 'aria-current="true"' : ''}><span title="${esc(jobTip(JOBS[b]))}">${esc(jobName(JOBS[b]))}</span><b>${squares(b).filter(x => p.learned.includes(x[1])).length}/${squares(b).length}</b></button>`).join('') || '<p class="dim">No Board Yet</p>')).join('')
    + (all ? `<h4>All Boards</h4>${JOBS.map((j, b) => `<button data-board=":${b}" ${who == null && b === board ? 'aria-current="true"' : ''}><span title="${esc(jobTip(j))}">${esc(jobName(j))}</span></button>`).join('')}${randomized() ? '<button class="more" data-act="hide:boards"><span>Hide the Others Again</span></button>' : ''}` : '<button class="more" data-act="reveal:boards"><span>Show All Twelve Boards</span></button>');
  if (!head.firstChild) head.innerHTML = `<input class="narrow" type="search" placeholder="Filter by License or Item" aria-label="Highlight Squares" autocomplete="off"><div class="types sizes" role="group" aria-label="Size of the Board">${SIZES.map(([k, n]) => `<button data-act="boardsize:${k}">${n}</button>`).join('')}</div><p class="told"></p><p class="legend">${KINDS.map(([k, n]) => `<span class="${k}">${n}</span>`).join('')}<span class="own"><u>1/3</u>You Have Some of It</span></p>`;
  const input = head.querySelector('.narrow'); if (input.value !== words) input.value = words;
  head.querySelectorAll('.sizes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.act === 'boardsize:' + setting('boardSize', 'names')));
  const ok = board != null && known(); head.hidden = !ok;
  if (!ok) { drawn = ''; pane.innerHTML = `<p class="empty">${known() ? 'The License Boards of your party appear here once the game has run while the app is open.' : 'The app cannot read the License Boards of your randomizer. Choose its folder in Options.'}</p>`; return; }
  const got = who == null ? 0 : squares(board).filter(x => learnedBy(who).has(x[1])).length;
  const told = head.querySelector('.told'); told.textContent = told.title = mark != null ? sentence(licenses()[mark]) : who == null ? jobTip(JOBS[board]) : `${PEOPLE[who]} has learned ${got} of ${squares(board).length} Licenses here.`;
  const now = [who, board, mark, words, setting('boardSize', 'names'), S.rev, S.liveRev, S.seedInfo.rev].join('|'); if (now === drawn) return; // keeps the place one has scrolled to
  const fresh = drawn === '' || drawn.split('|').slice(0, 3).join() !== [who, board, mark].join(), x = pane.scrollLeft, y = pane.scrollTop;
  drawn = now; draw();
  const s = pane.querySelector('[aria-current]') || fresh && (pane.querySelector('.next') || pane.querySelector('.got'));
  if (fresh && s) { const a = s.getBoundingClientRect(), b = pane.getBoundingClientRect(), z = a.width / s.offsetWidth || 1; pane.scrollLeft = x + (a.left - b.left) / z - pane.clientWidth / 2 + s.offsetWidth / 2; pane.scrollTop = y + (a.top - b.top) / z - pane.clientHeight / 2 + s.offsetHeight / 2; } else { pane.scrollLeft = x; pane.scrollTop = y; }
}
nav.addEventListener('click', e => { const b = e.target.closest('[data-board]'); if (!b) return; const [c, n] = b.dataset.board.split(':'); who = c === '' ? null : +c; board = +n; if (!squares(board).some(x => x[1] === mark)) mark = null; drawn = ''; renderBoards(); });
head.addEventListener('input', e => { if (e.target.matches('.narrow')) boardWords(e.target.value); });
pane.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); return; } const b = e.target.closest('.sq'); if (b) { mark = +b.dataset.go.split(':')[1]; const [x, y] = [pane.scrollLeft, pane.scrollTop]; renderBoards(); pane.scrollLeft = x; pane.scrollTop = y; } }, true);
let grab = null, moved = false; // drag the board around like the map
pane.addEventListener('pointerdown', e => { grab = [e.clientX, e.clientY, pane.scrollLeft, pane.scrollTop]; moved = false; });
addEventListener('pointermove', e => { if (!grab || !(e.buttons & 1)) return; const dx = e.clientX - grab[0], dy = e.clientY - grab[1]; if (Math.hypot(dx, dy) > 5) moved = true; if (moved) { pane.scrollLeft = grab[2] - dx; pane.scrollTop = grab[3] - dy; } });
addEventListener('pointerup', () => { grab = null; });

// what a square without items does, in words. The game leaves some of its own texts empty; then one of the same kind says it
function does(l) {
  const n = l.contents[0], k = kindOf(l)[0], text = n => S.seed.augments?.[n] || S.G.augments[n]?.text || '', family = n => (S.G.augments[n]?.name || '').replace(/ \d+$/, '');
  if (k === 'mist') return 'A Quickening. Only one character can learn it.';
  if (k === 'esper') return 'Allows you to summon this Esper. Only one character can learn it.';
  if (n === 114) return 'The commands Attack and Items. Everyone starts with it.';
  if (n === 128) return 'Unlocks a second License Board.';
  if (n >= 104 && n <= 113) return l.contents.length > 1 ? `Adds ${l.contents.length} Gambit Slots.` : 'Adds a Gambit Slot.';
  const hp = l.name.match(/^\+(\d+) HP/); if (hp) return `Raises the highest HP by ${hp[1]}.`;
  const other = text(n) ? n : Object.keys(S.G.augments).find(x => family(x) === family(n) && text(x));
  return other != null && text(other) || 'Makes the character who learns it stronger.';
}
export function licensePage(id, { h, sec, owned: rows, hint }) { // who can have a square, all six of them one below the other, and what it gives
  const l = licenses()[+id], k = kindOf(l)[1], things = contents(l);
  const people = everybody(party().map(p => {
    const b = p.boards.find(b => squares(b).some(x => x[1] === l.id)), got = p.learned.includes(l.id);
    return { c: p.c, name: PEOPLE[p.c], jobs: p.boards.map(b => JOBS[b]), license: l, state: got ? 'now' : b != null ? 'later' : 'never', way: b != null && !got ? wayTo(p.c, b, l.id) : null };
  })).map(u => {
    const far = u.way, says = u.state === 'away' ? 'Not in the Party Yet' : u.state === 'now' ? 'Learned' : !u.jobs.length ? 'No License Board Yet' : u.state === 'never' ? 'Not on the Board' : far ? `${far.lp} LP<small>${far.ids.length > 1 ? `${far.ids.length} Squares` : 'The Next Square'}</small>` : 'On the Board';
    const inside = `${face(u, 38)}<span>${u.name}</span><em>${says}</em>`;
    return `<li class="${u.state}">${u.jobs.length ? `<button data-act="board:${u.c}:${l.id}">${inside}</button>` : inside}</li>`;
  });
  return h(l.name, `${k}, ${l.lp} LP`) + (party().length ? sec('Who Can Learn It', `<ul class="users">${people.join('')}</ul>`, hint(LICENSE_HINT)) : '') + (things.length ? sec('What It Unlocks', rows(things)) : sec('What It Gives', `<p>${esc(does(l))}</p>`));
}
