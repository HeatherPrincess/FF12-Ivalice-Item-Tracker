// What gear does, drawn the same way everywhere: stats, elements, status effects and passives, in the game's colours and with its small pictures.
import { S, esc } from './store.js';

const ELEMENTS = ['Fire', 'Lightning', 'Ice', 'Earth', 'Water', 'Wind', 'Holy', 'Dark']; // in the order of the pictures
const GOOD = ['Protect', 'Shell', 'Haste', 'Bravery', 'Faith', 'Reflect', 'Invisible', 'Regen', 'Float', 'Bubble', 'Libra'];

// key: name, short name, what it means, unit
export const STATS = {
  def: ['Defense', 'Def.', 'Lowers the damage of physical attacks.'],
  mres: ['Magick Resist', 'Magick Resist', 'Lowers the damage of Magicks.'],
  atk: ['Attack', 'Attack', 'Increases the damage of your attacks.'],
  evade: ['Evade', 'Evade', 'Chance to block or parry physical attacks.'],
  mevade: ['Magick Evade', 'Magick Evade', 'Chance to block Magicks.'],
  kb: ['Knockback', 'Knock\u00adback', 'Chance to knock the enemy back.', '%'],
  combo: ['Combo/Critical', 'Combo', 'Chance to hit several times in a row. With guns, bows, crossbows, measures and hand-bombs it is the chance of a critical hit.', '%'],
  ct: ['Charge Time', 'CT', 'Charge Time (CT): how long you wait before each attack. Lower is faster.'],
  range: ['Range', 'Range', 'How far it can reach.'],
};
export const BONUS = { hp: ['HP', 'HP'], mp: ['MP', 'MP'], str: ['Strength', 'STR'], mag: ['Magick Power', 'MAG'], vit: ['Vitality', 'VIT'], spd: ['Speed', 'SPD'] };
const OF = { weapon: ['atk', 'evade', 'kb', 'combo', 'ct', 'range'], ammo: ['atk', 'evade'], shield: ['evade', 'mevade'], armor: ['def', 'mres'], accessory: ['def', 'mres'] };
export const EFFECTS = {
  elem: ['Element', 'Element', 'The element of its attacks.', s => s.elem],
  hit: ['On Hit', 'On Hit', 'Status effects a hit can cause, and the chance.', s => s.onhit],
  boost: ['Boost', 'Boost', 'Your attacks with this element deal more damage.', s => s.bonus?.boost],
  absorb: ['Absorb', 'Absorb', 'Damage of this element heals you.', s => s.bonus?.absorb],
  immune: ['Immune', 'Immune', 'You are immune to this element or status effect.', s => [...s.bonus?.elemImmune || [], ...s.bonus?.immune || []]],
  half: ['Half Damage', 'Half', 'You take half the damage of this element.', s => s.bonus?.half],
  weak: ['Weak', 'Weak', 'You take more damage of this element.', s => s.bonus?.weak],
  auto: ['Equip', 'Equip', 'You have this status effect while wearing it.', s => s.bonus?.auto],
};
const PASSIVE = 'A special ability you have while wearing it.';
export const effectsOf = (s, k) => EFFECTS[k][3](s) || [];
export const bonusOf = (s, k) => s.bonus?.[k] || 0;
export const augment = name => { const [k, a] = Object.entries(S.G.augments).find(x => x[1].name === name) || []; return a ? S.seed.augments?.[k] || a.text : ''; };

export function traits(s) { // all of it in words, worded like the game does; the filter looks through these
  if (!s) return [];
  const out = s.augment ? [s.augment] : [], put = (k, f) => { for (const x of effectsOf(s, k)) out.push(f(x)); };
  put('absorb', x => `Absorb: ${x}`); put('immune', x => `Immune: ${x}`); put('half', x => `Half Damage: ${x}`); put('weak', x => `Weak: ${x}`);
  put('boost', x => `Boosts ${x} damage`); put('auto', x => `Equip: ${x}`); put('hit', x => `On Hit: ${x} (${s.hit}%)`); put('elem', x => `Element: ${x}`);
  return out;
}

const tone = n => ELEMENTS.includes(n) ? n.toLowerCase() : GOOD.includes(n) ? 'good' : 'bad';
// effects.png: 56 pixels each, ten in a row, the elements first and then the status effects by their number
export function mark(n, size = 20) {
  const e = ELEMENTS.indexOf(n), c = e < 0 ? 8 + S.G.statuses.indexOf(n) : e, part = e < 0 ? 54 : 47, k = size / part, off = (56 - part) / 2;
  if (c < 8 && e < 0 || n === 'HP Critical') return '';
  return `<i class="fx-pic" style="width:${size}px;height:${size}px;background-size:${560 * k}px ${224 * k}px;background-position:${-(c % 10 * 56 + off) * k}px ${-(Math.floor(c / 10) * 56 + off) * k}px"></i>`;
}
export const effect = (n, chance, size) => `<span class="fx t-${tone(n)}">${mark(n, size)}<span>${esc(n)}${chance != null ? ` ${chance}%` : ''}</span></span>`;
const zero = v => v ? '' : ' class="none"';

// ---------------------------------------------------------------- the page of one item: every row has its place, also when there is nothing in it
export function statTable(s, hidden) { // hidden: the same table with question marks, so that nothing on the page moves once they are known
  const row = (name, tip, v, text) => `<dt title="${esc(tip)}"${zero(!hidden && v)}>${name}</dt><dd${zero(!hidden && v)}>${hidden ? '?' : text}</dd>`;
  const own = OF[s.kind].map(k => row(STATS[k][0], STATS[k][2], s[k], `${s[k] ?? 0}${STATS[k][3] || ''}`)), extra = Object.keys(BONUS).map(k => row(BONUS[k][0], `Added to your ${BONUS[k][0]}.`, bonusOf(s, k), `+${bonusOf(s, k)}`));
  return `<div class="twin"><dl class="stats">${own.join('')}</dl><dl class="stats">${extra.join('')}</dl></div>`;
}
// what the words mean, for those who do not know them from the game: [name, meaning]
export function gearTerms(kind) {
  const arms = kind === 'weapon' || kind === 'ammo';
  return [...OF[kind].map(k => STATS[k]), ...Object.keys(EFFECTS).filter(k => arms || k !== 'elem' && k !== 'hit').map(k => EFFECTS[k]), ...(arms ? [] : [['Passive', '', PASSIVE]])].map(x => [x[0], x[2]]);
}
export function effectTable(s, hidden) {
  if (hidden) return effectTable({ kind: s.kind }).replaceAll('None', '?');
  const arms = s.kind === 'weapon' || s.kind === 'ammo', keys = Object.keys(EFFECTS).filter(k => arms || k !== 'elem' && k !== 'hit');
  const rows = keys.map(k => { const l = effectsOf(s, k); return `<dt title="${esc(EFFECTS[k][2])}"${zero(l.length)}>${EFFECTS[k][0]}</dt><dd${zero(l.length)}>${l.map(n => effect(n, k === 'hit' ? s.hit : null, 22)).join('') || 'None'}</dd>`; });
  if (!arms) rows.push(`<dt title="${PASSIVE}"${zero(s.augment)}>Passive</dt><dd${zero(s.augment)}>${s.augment ? `<b class="aug">${esc(s.augment)}</b><small>${esc(augment(s.augment))}</small>` : 'None'}</dd>`);
  return `<dl class="effects">${rows.join('')}</dl>`;
}

// ---------------------------------------------------------------- the list: columns
const six = Object.keys(BONUS), marks = ['boost', 'absorb', 'immune', 'half', 'weak', 'auto'];
export const COLUMNS = {
  weapon: ['atk', 'evade', 'kb', 'combo', 'ct', 'extra', 'elem', 'hit', ...marks],
  armor: ['def', 'mres', 'evade', 'mevade', ...six, ...marks, 'aug'],
  accessory: ['def', 'mres', ...six, ...marks, 'aug'],
};
export const titleOf = k => k === 'extra' ? ['Stats', 'Stats it increases.'] : k === 'aug' ? ['Passive', PASSIVE] : STATS[k] ? STATS[k].slice(1, 3) : BONUS[k] ? [BONUS[k][1], `Added to your ${BONUS[k][0]}.`] : EFFECTS[k].slice(1, 3);
export const isNumber = k => k in STATS || k in BONUS;
export function valueOf(s, k) { // to sort by
  if (k in STATS) return s[k] ?? -1;
  if (k in BONUS) return bonusOf(s, k);
  if (k === 'extra') return six.reduce((n, x) => n + bonusOf(s, x), 0);
  if (k === 'aug') return s.augment || '';
  return effectsOf(s, k).join(' ');
}
const plus = (s, k) => `<span class="plus p-${k}">${BONUS[k][1]}&nbsp;+${bonusOf(s, k)}</span>`;
export function cell(s, k) {
  if (k in STATS) return s[k] == null || !OF[s.kind].includes(k) ? `<em class="none k-${k}">\u2013</em>` : `<em class="k-${k}${s[k] ? '' : ' none'}">${s[k]}${STATS[k][3] || ''}</em>`;
  if (k in BONUS) { const v = bonusOf(s, k); return `<em class="k-${k} ${v ? 'p-' + k : 'none'}">${v ? '+' + v : 0}</em>`; }
  if (k === 'extra') return `<span class="k-extra">${six.filter(x => bonusOf(s, x)).map(x => plus(s, x)).join(' ') || '<i class="none">\u2013</i>'}</span>`;
  if (k === 'aug') return `<span class="k-aug aug" title="${esc(s.augment ? augment(s.augment) : '')}">${s.augment ? esc(s.augment) : '<i class="none">\u2013</i>'}</span>`;
  const l = effectsOf(s, k), n = l.length > 2 ? 1 : l.length;
  return `<span class="k-fx k-${k}" title="${esc(l.length ? `${EFFECTS[k][0]}: ${l.join(', ')}` : '')}">${l.slice(0, n).map(x => effect(x, k === 'hit' ? s.hit : null)).join('') || '<i class="none">\u2013</i>'}${l.length > n ? `<small>+${l.length - n}</small>` : ''}</span>`;
}
// the same in one line of words, for windows that are too narrow for the columns
export function inWords(s) {
  const out = six.filter(k => bonusOf(s, k)).map(k => plus(s, k));
  for (const k of Object.keys(EFFECTS)) { const l = effectsOf(s, k); if (l.length) out.push(`<span class="group"><i>${EFFECTS[k][1]}</i>${l.length > 4 ? `<span>${l.length} Kinds</span>` : l.map(x => effect(x, k === 'hit' ? s.hit : null, 17)).join('')}</span>`); }
  if (s.augment) out.push(`<span class="aug">${esc(s.augment)}</span>`);
  return out.join('');
}

// ---------------------------------------------------------------- the short form, for shops, finds and the stream: the numbers first, then the pictures.
// The pictures stand in the order of the columns above, and each carries the letter of its column
const LETTERS = { elem: 'E', hit: 'OH', boost: 'B', absorb: 'A', immune: 'Im', half: 'H', weak: 'W', auto: 'Eq' };
const SHORT = { atk: 'ATK', def: 'DEF', mres: 'MRES', evade: 'EVA', mevade: 'MEVA' };
const numbers = s => (s.kind === 'weapon' || s.kind === 'ammo' ? ['atk'] : OF[s.kind]).filter(k => s[k]).map(k => `<span class="num" title="${STATS[k][0]}"><small>${SHORT[k]}</small>${s[k]}</span>`);
const pictures = (s, size) => Object.keys(LETTERS).flatMap(k => {
  const l = effectsOf(s, k), n = l.length > 3 ? 2 : l.length, tip = x => `${EFFECTS[k][0]}: ${x}${k === 'hit' ? ` ${s.hit}%` : ''}`;
  return [...l.slice(0, n).map(x => `<span class="mk m-${k}" title="${esc(tip(x))}">${mark(x, size) || `<small>${esc(x)}</small>`}<sup>${LETTERS[k]}</sup></span>`), ...(l.length > n ? [`<span class="mk m-${k} more" title="${esc(tip(l.slice(n).join(', ')))}">+${l.length - n}<sup>${LETTERS[k]}</sup></span>`] : [])];
});
export function brief(s, size = 22) {
  if (!s) return '';
  return [...numbers(s), ...pictures(s, size), ...six.filter(k => bonusOf(s, k)).map(k => plus(s, k)), ...(s.augment ? [`<span class="aug" title="${esc(augment(s.augment))}">${esc(s.augment)}</span>`] : [])].join('');
}
export const letterTerms = () => Object.entries(LETTERS).map(([k, l]) => [l, `${EFFECTS[k][0]}. ${EFFECTS[k][2]}`, `m-${k}`]);
