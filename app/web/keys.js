// Choosing buttons of the controller and keys of the keyboard: by pressing them, alone or several together, or from a list of ready-made ones.
import { esc } from './store.js';

const XBOX = { L2: 'LT', R2: 'RT', L1: 'LB', R1: 'RB', L3: 'Left Stick', R3: 'Right Stick', Select: 'View', Start: 'Menu', Square: 'X', Triangle: 'Y', Circle: 'B', Cross: 'A' };
const PAD = ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Select', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right']; // in the order browsers number them
const F = n => Array.from({ length: n }, (_, i) => 'F' + (i + 1));
const NAMES = { ArrowUp: 'Up Arrow', ArrowDown: 'Down Arrow', ArrowLeft: 'Left Arrow', ArrowRight: 'Right Arrow', PageUp: 'Page Up', PageDown: 'Page Down', ScrollLock: 'Scroll Lock', CapsLock: 'Caps Lock' };
const BY_NUMBER = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'Shift', 17: 'Ctrl', 18: 'Alt', 19: 'Pause', 20: 'CapsLock', 32: 'Space', 33: 'PageUp', 34: 'PageDown', 35: 'End', 36: 'Home', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 45: 'Insert', 46: 'Delete', 106: 'NumMultiply', 107: 'NumAdd', 109: 'NumSubtract', 110: 'NumDecimal', 111: 'NumDivide', 145: 'ScrollLock' };
const keyName = n => n >= 65 && n <= 90 || n >= 48 && n <= 57 ? String.fromCharCode(n) : n >= 96 && n <= 105 ? 'Num' + (n - 96) : n >= 112 && n <= 135 ? 'F' + (n - 111) : BY_NUMBER[n];
const FIRST = ['Ctrl', 'Alt', 'Shift'];

export const WHAT = {
  lookButton: { std: 'L2', none: 'off', title: 'Buttons on the Controller', press: 'Press the button now, or several together, then let go. If nothing happens here, go back to the game and press them there.', ready: ['L2', 'R2', 'L1', 'R1', 'L3', 'R3', 'Select', 'Start', 'Square', 'Triangle', 'Circle', 'Cross', 'Up', 'Down', 'Left', 'Right', 'L1+R1', 'L2+R2', 'L3+R3', 'L1+Select', 'R1+Select', 'Select+Up', 'Select+Down'] },
  lookKey: { std: '', none: '', title: 'Keys on the Keyboard', press: 'Press the key now, or several together, then let go. Esc stops this.', ready: [...F(12), 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Ctrl+F1', 'Ctrl+F2', 'Shift+F1', 'Shift+F2'] },
};
const say = (k, b) => k === 'lookButton' ? b + (XBOX[b] ? ` (Xbox: ${XBOX[b]})` : '') : (NAMES[b] || b).replace(/^Num(?=\d|[A-Z])/, 'Numpad ');
export const sayAll = (k, v) => v && v !== WHAT[k].none ? v.split('+').map(b => say(k, b)).join(' + ') : 'None';
const caps = (k, v) => v && v !== WHAT[k].none ? v.split('+').map(b => `<kbd>${esc(say(k, b))}</kbd>`).join('<i>+</i>') : '<kbd class="none">None</kbd>';
const list = (k, v) => `<option value="${WHAT[k].none}">None</option>${v && v !== WHAT[k].none && !WHAT[k].ready.includes(v) ? `<option value="${esc(v)}" selected>Your Own: ${esc(sayAll(k, v))}</option>` : ''}${WHAT[k].ready.map(b => `<option value="${b}" ${v === b ? 'selected' : ''}>${esc(sayAll(k, b))}</option>`).join('')}`;
export const comboBox = (k, v) => `<div class="combo" data-combo="${k}"><h3>${WHAT[k].title}</h3><p class="held"><span>${caps(k, v)}</span><button type="button" class="btn" data-record>Press Your Own</button></p>
  <label><span>Or Choose One of These</span><select name="${k}">${list(k, v)}</select></label><p class="dim" data-said aria-live="polite"></p></div>`;

// both the page and the running game may see the controller, depending on which of them is in front. The first one that knows wins
function pads(stop) {
  return new Promise(done => {
    const seen = new Set(), at = () => { const s = new Set(); for (const p of navigator.getGamepads?.() || []) if (p) PAD.forEach((n, i) => { if (p.buttons[i]?.pressed) s.add(n); }); return s; };
    let before = at();
    const t = setInterval(() => {
      const now = at(); before = new Set([...before].filter(b => now.has(b)));
      for (const b of now) if (!before.has(b)) seen.add(b);
      if (seen.size && ![...now].some(b => !before.has(b))) end([...seen]);
    }, 15);
    const end = l => { clearInterval(t); fetch('/api/record?stop').catch(() => {}); done(l); };
    stop.addEventListener('abort', () => end([]));
    (async () => { while (!stop.aborted) { const r = await fetch('/api/record', { signal: stop }).then(r => r.json()).catch(() => null); if (r?.buttons?.length) return end(r.buttons); if (!r?.game) await new Promise(f => setTimeout(f, 1000)); } })();
  });
}
function keys(stop) {
  return new Promise(done => {
    const held = new Set(), seen = [];
    const down = e => {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') return end([]);
      const n = keyName(e.keyCode); if (!n) return end(null);
      held.add(n); if (!seen.includes(n)) seen.push(n);
    }, up = e => { e.preventDefault(); e.stopPropagation(); held.delete(keyName(e.keyCode)); if (seen.length && !held.size) end(seen); };
    const end = l => { removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); done(l); };
    addEventListener('keydown', down, true); addEventListener('keyup', up, true);
    stop.addEventListener('abort', () => end([]));
  });
}
const inOrder = (k, l) => k === 'lookButton' ? PAD.filter(b => l.includes(b)) : [...FIRST.filter(b => l.includes(b)), ...l.filter(b => !FIRST.includes(b))];
let busy = null; // what is being recorded right now
export const stopRecording = () => busy?.abort();
export const recording = () => !!busy;
export function useCombos(root, save) { // save(key, value)
  for (const box of root.querySelectorAll('[data-combo]')) {
    const k = box.dataset.combo, pick = box.querySelector('select'), btn = box.querySelector('[data-record]'), said = box.querySelector('[data-said]');
    const take = v => { save(k, v); box.querySelector('.held span').innerHTML = caps(k, v); pick.innerHTML = list(k, v); pick.value = v; };
    pick.onchange = () => { said.textContent = ''; take(pick.value); };
    btn.onclick = async () => {
      if (busy) { const mine = btn.dataset.on; stopRecording(); if (mine) return; await 0; }
      const mine = busy = new AbortController(); btn.dataset.on = 1; btn.textContent = 'Stop'; box.classList.add('live'); said.textContent = WHAT[k].press; btn.blur();
      const l = await (k === 'lookButton' ? pads : keys)(mine.signal);
      if (busy === mine) busy = null;
      delete btn.dataset.on; btn.textContent = 'Press Your Own'; box.classList.remove('live');
      if (l?.length) { const v = inOrder(k, l).slice(0, 4).join('+'); take(v); said.textContent = `Saved: ${sayAll(k, v)}`; }
      else said.textContent = l ? '' : 'That key cannot be used. Please choose another one.';
    };
  }
}
