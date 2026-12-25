// What magicks, technicks and things to use up do: the text from the game's menus, and the numbers and rules behind it.
import { S, esc } from './store.js';
import { effect, mark } from './effects.js';
import { ownText } from './edits.js';
import { shadesNow, isBlack, steals, oddsNow } from './chances.js';

export const helpOf = i => S.seed.helps?.[i.id] || i.help || ''; // a randomizer may have written something else
export function moveOf(n) {
  const own = n == null ? null : S.G.moves[n], now = n == null ? null : S.seed.moves?.[n];
  if (!now) return own || null;
  const { way, by, far, size, aim } = own || {}; // a seed that an older version of the app has read lacks some of them
  return { way, by, ...(now.far == null && now.size == null ? { far, size, aim } : {}), ...now };
}
export const moveFor = i => moveOf(i.act ?? i.mv);
const HARM = ['KO', 'Stone', 'Petrify', 'Stop', 'Sleep', 'Confuse', 'Doom', 'Blind', 'Poison', 'Silence', 'Sap', 'Oil', 'Reverse', 'Disable', 'Immobilize', 'Slow', 'Disease', 'Lure', 'Berserk', 'HP Critical'];
const BY_LEVEL = [40, 41, 42, 46, 47, 48, 50, 51, 52, 53, 55, 58, 59], BY_POWER = [3, 9, 10, 12, 14]; // what their chance to hit depends on: the levels, or Magick Power and Vitality
export const chanceOf = m => m.way === 49 || m.way === 43 ? 0 : m.hit || m.st && m.chance ? Math.round((m.hit || 100) * (m.st && m.chance || 100) / 100) : 100; // first it has to work at all, then the status effect may have a chance of its own. 0: every enemy has chances of its own

// The game works out almost everything by a rule of its own. The number of the rule, and what comes of it.
// say: one plain sentence for the lists (or two lines). It starts with a verb: Deals, Restores, Causes. Without it the rows below say enough.
// dmg, hp, mp, x: for the item's page, one line or several; true if the potency says it. cures and causes: status effects that belong to the rule; own: these hit the one who uses it
// Every number here was read from the code of the game, not from a guide.
const num = n => n.toLocaleString('en-US'), fixed = m => num(m.pow * (m.by || 1)), share = m => m.pow >= 100 ? 'Max HP' : `${m.pow}% of Max HP`;
const tier = (n, steps, words) => words[steps.filter(s => n >= s).length], all = m => m.wide ? 'All Allies in Range' : 'One Target';
const deals = m => `Deals ${tier(m.pow, [50, 100, 140], ['Small', 'Medium', 'Heavy', 'Massive'])}${m.el?.length ? ' ' + m.el.join(' and ') : ''} Damage`; // Fire, Fira, Firaga, Flare
const heals = m => `Restores a ${tier(m.pow, [40, 80, 110], ['Small', 'Medium', 'Large', 'Very Large'])} Amount of HP to ${all(m)}`; // Cure, Cura, Curaga, Curaja
const raise = m => ({ say: `Revives an Ally with ${share(m)}`, hp: m.pow >= 100 ? 'All' : `${m.pow}% of the Ally\u2019s Max HP`, cures: true }), part = m => ({ say: `Deals Damage Equal to ${m.pow}% of the Target\u2019s Max HP`, dmg: `${m.pow}% of the Target\u2019s Max HP` });
const flat = m => ({ say: `Deals ${fixed(m)} Fixed Damage`, dmg: `Always ${fixed(m)}` }), lowers = (what, by) => () => ({ say: `Lowers the Target\u2019s ${what} by ${by}%`, x: [`Lowers ${what} by ${by}%`, 'Can Be Used Several Times on the Same Target'] });
// what Shades of Black can cast: the ones with the same chance together, one family of magicks per line
const FAMILIES = ['Fire Fira Firaga', 'Thunder Thundara Thundaga', 'Blizzard Blizzara Blizzaga', 'Aero Aeroga', 'Aqua Bio Shock', 'Scourge Flare Ardor Scathe', 'Blind Blindga', 'Poison Toxify', 'Silence Silencega', 'Sleep Sleepga'].map(f => f.split(' '));
function shades() {
  const by = new Map(), all = shadesNow(), sum = all.reduce((n, x) => n + x[1], 0), out = [], pct = n => `${Math.round(n * 10) / 10}%`;
  for (const [i, n] of all) by.set(pct(n), [...by.get(pct(n)) || [], i]);
  for (const [n, l] of [...by].sort((a, b) => parseFloat(b[0]) - parseFloat(a[0]))) {
    const names = l.map(i => S.G.moves[i]?.name || `Unknown Magick ${i}`), rest = names.filter(x => !FAMILIES.flat().includes(x)), kind = l.every(isBlack) ? 'Black Magick' : 'Magick';
    out.push(l.length > 1 ? `${n} Chance to Cast Any of These ${kind}s:` : `${n} Chance to Cast This ${kind}:`, ...FAMILIES.map(f => f.filter(x => names.includes(x)).join(', ')).filter(Boolean));
    for (let k = 0; k < rest.length; k += 3) out.push(rest.slice(k, k + 3).join(', '));
  }
  return sum < 99.95 ? [...out, `${pct(100 - sum)} Chance to Cast None of Them`] : out;
}
const stolen = k => ['Common', 'Uncommon', 'Rare'].map((n, i) => `${steals('steal' + i)[k]}% ${n}`).join(', ');
const RULES = {
  4: m => ({ say: heals(m), hp: true }), 5: m => ({ say: `Fully Restores HP to ${all(m)}`, hp: 'All' }), 6: raise, 36: raise, 31: m => ({ say: `Restores ${fixed(m)} HP`, hp: fixed(m) }), 32: m => ({ say: `Restores ${fixed(m)} MP`, mp: fixed(m) }), 33: m => ({ say: `Fully Restores HP and MP to ${all(m)}`, hp: 'All', mp: 'All' }),
  7: () => ({ dmg: true }), 8: () => ({ say: 'Deals Damage Equal to Your Missing HP', dmg: 'Your Max HP Minus Your Current HP' }), 9: () => ({ say: 'Removes the Target from Battle', x: 'Removes the Target from Battle' }),
  11: () => ({ say: 'Deals Damage and Restores the Same Amount of Your HP', dmg: true, hp: 'Same Amount as the Damage, to Yourself' }), 12: () => ({ say: 'Steals MP from the Target', mp: 'Same Amount as the MP Stolen, to Yourself' }),
  14: part, 37: part, 59: flat, 107: flat,
  16: () => ({ say: 'Deals Random Damage Equal to 10-100% of Your Max HP', dmg: 'Your Max HP Divided by a Random Number from 1 to 10' }), 17: () => ({ say: 'Deals 1/3 of the Damage Dealt by Your Knots of Rust', dmg: ['1/3 of the Damage Your Knots of Rust Dealt', 'Up to 60,000'], x: 'Starts Counting Again After Each Use' }), 18: () => ({ say: 'Deals Random Damage up to Your Max HP', dmg: 'Random, up to Your Max HP' }), 19: () => ({ say: ['50% 0-9,999 Damage', '50% 30,000 Damage'], dmg: ['50% 0-9,999', '50% 30,000'] }),
  38: () => ({ say: 'Restores a Small Amount of HP to an Ally in Critical HP', hp: 'Random, 0-20% of the Ally\u2019s Max HP', x: 'Only Works on an Ally in Critical HP' }), 54: () => ({ say: 'Sacrifice Self to Revive an Ally with Full HP', hp: 'All of an Ally\u2019s HP', causes: true, own: true, x: 'Revives an Ally by Sacrificing Yourself' }),
  100: () => ({ say: 'Sets an Ally\u2019s HP to 10x Your MP by Using All Your MP', hp: 'Sets It to 10x Your MP', x: 'Uses All Your MP' }), 43: () => ({ say: ['Restores MP Based on Character Level', 'Lose All MP if It Fails'], mp: '1-1.5x Your Level, to Yourself', x: ['You Lose All MP if It Fails', 'Chance with No MP: 99%', 'Chance with Half Your MP: 49%', 'Chance with Full MP: 0%'] }),
  39: () => ({ say: shadesNow().every(([i]) => isBlack(i)) ? ['Casts a Random Black Magick', 'Includes Black Magick Not Learnt'] : ['Casts a Random Magick', 'Includes Magick Not Learnt'], x: [...shades(), 'Costs No MP'] }),
  41: m => ({ say: 'Copies Harmful Status Effects You Have onto the Target Enemy', x: m.st?.length ? `Can Copy ${m.st.join(', ')}` : 'Copies Your Harmful Status Effects' }), 42: () => ({ say: 'Adds One More Elemental Weakness to the Target', x: ['Picks 1 of the 8 Elements at Random', 'The Target Also Loses Its Resistance to That Element', 'Fails if the Target Is Already Weak to It'] }), 46: lowers('Strength', 30), 47: lowers('Magick Power', 30), 51: lowers('Defense', 10), 52: lowers('Magick Resist', 10),
  45: () => ({ say: 'Deals 1.7x Weapon Damage by Sacrificing 20% of Your Max HP', dmg: '1.7x Your Weapon Damage', x: ['Uses 20% of Your Max HP', 'Never Misses'] }), 48: () => ({ say: ['Consumes 0-99% of Your HP to KO the Target', 'KOs You Instead if It Fails'], causes: true, x: ['55%: KOs the Target and Consumes 0-99% of Your Current HP', '45%: KOs You and Does Not Hurt the Target', 'Nothing Happens if It Misses or the Target Is Immune to KO'] }),
  50: () => ({ say: 'Deals Ranged Attacks with Melee Weapons', dmg: 'Your Attack x a Random Number from 0 to the Target\u2019s Level', x: 'Only Works with Melee Weapons' }), 55: () => ({ say: ['Leaves the Target with 0-8 HP', 'Only Works While Blind'], dmg: 'Leaves the Target with 0-8 HP', x: ['Only Works While Blind', '1 in 9 Hits Causes KO'] }),
  40: () => ({ say: 'Deals Fixed Damage Based on Character Level x Game Clock', dmg: ['Your Level x the Last Digit of the Minutes Played, Squared', 'Digit 9: 81x Your Level', 'Digit 5: 25x Your Level', 'Digit 0: No Damage'] }), 56: () => ({ say: ['Deals Fixed Damage Doubling Every Hit', 'Loses Accuracy Every Hit Until It Misses'], dmg: ['1, 2, 4, 8 and So On, up to 65,536', 'Starts Again at 1 After a Miss'], x: ['Chance After 4 Hits: 86%', 'Chance After 8 Hits: 74%', 'Chance After 12 Hits: 54%', 'Chance After 16 Hits: 26%'] }),
  60: () => ({ say: ['Deals Fixed Damage Based on Total Steps Taken', 'Resets Accumulated Damage After Usage'], dmg: ['0-99 Steps: 1 per Step', '100-499 Steps: 2 per Step', '500-989 Steps: 3 per Step', '990-999 Steps: 10 per Step'], x: 'The Steps Start Again at 0 After 999 and After Each Use' }), 61: () => ({ say: 'Deals Damage by Throwing Gil, Split Between All Targets', dmg: 'The Gil You Throw, Split Between All Targets', x: ['Throws as Much Gil as Your Party Has HP, up to 10,000', 'Fails if You Have Less Gil than That'] }),
  49: () => oddsNow().stealAll ? { say: 'Steals All the Items from the Target', x: 'Steals All the Items at Once' } : { say: 'Steals an Item from the Target', x: ['Steals an Item', `Chances: ${stolen(0)}`, `With Thief\u2019s Cuffs: ${stolen(1)}`] }, 57: () => ({ say: 'Reveals More Information About Enemies', gives: true, x: 'Reveals More Information About Enemies' }), 58: () => ({ say: 'Captures a Target in Critical HP for Loot', x: 'Captures a Target in Critical HP for Loot' }),
};
const TELLS = [1, 2, 3, 7, 10, 13, 34, 35, 53]; // the rules whose status effects say what happens. Others only need one, or list what they may pass on
const POWERED = [4, 7, 11, 12]; // the rules that use the potency as it is; for the others the words above say it
export const powerOf = m => m && (m.way == null || POWERED.includes(m.way)) ? m.pow || 0 : 0;
const NAMES = { dmg: 'Damage', hp: 'Restores HP', mp: 'Restores MP', cures: 'Cures', removes: 'Removes', gives: 'Gives', causes: 'Causes', x: 'Special' };
function sorted(m) { // { say, dmg, hp, mp, x: how much, cures, removes, gives, causes: [status effects], own }
  const r = RULES[m.way]?.(m) || {}, out = { say: r.say, own: r.own, dmg: r.dmg, hp: r.hp, mp: r.mp, x: r.x }, st = m.st?.length ? m.st : m.way === 48 ? ['KO'] : [], bad = st.every(x => HARM.includes(x));
  if (!st.length) return out;
  const to = r.cures ? 'cures' : r.causes ? 'causes' : r.gives ? 'gives' : m.way != null && !TELLS.includes(m.way) ? '' : m.off ? bad ? 'cures' : 'removes' : bad ? 'causes' : 'gives';
  if (to) out[to] = st;
  return out;
}
// what it does, piece by piece: [what, status effects]
const VERB = { dmg: deals, hp: () => 'Restores HP', mp: () => 'Restores MP' }, STATES = ['cures', 'removes', 'gives', 'causes'];
export const doing = m => { const l = sorted(m); return l.say ? [].concat(l.say).map(t => [t, []]) : Object.keys(NAMES).filter(k => l[k]).map(k => [VERB[k]?.(m) || (STATES.includes(k) ? NAMES[k] : l[k]), STATES.includes(k) ? l[k] : []]); };
// the kinds of things to use up
export const HEALING = 'Healing', STATUS = 'Status Effects', ATTACKS = 'Attacks';
export const purpose = m => [4, 5, 6, 31, 32, 33, 36].includes(m.way) || m.off && m.st?.every(x => HARM.includes(x)) ? HEALING : [1, 2, 3, 13, 35].includes(m.way) ? STATUS : ATTACKS;
// who it reaches. Only enemies have moves that go out from the one who uses them
const AIMS = { user: 'Character AOE', cone: 'Cone', line: 'Line' };
export const rangeOf = m => m.aim === 'self' ? 'Self' : m.wide ? AIMS[m.aim] || 'Target AOE' : 'Target';
const measured = () => Object.values(S.G.moves).some(m => m.far); // the data of an older version of the app does not know distances
const distance = m => m.aim === 'self' || !measured() ? '' : m.far || 'Weapon', area = m => m.wide && m.size ? m.size * 10 : ''; // both in the measure of the range of weapons

const pictures = (st, size, most) => st.slice(0, most).map(x => `<span title="${esc(x)}">${mark(x, size) || esc(x)}</span>`).join('') + (st.length > most ? `<small>+${st.length - most}</small>` : '');
const STATED = /\b(KO|Blind)\b/; // status effects inside of a sentence get their picture
const sentence = (t, size) => t.split(STATED).map(x => STATED.test(x) ? effect(x, null, size) : esc(x)).join('');
const written = (i, size) => ownText('effect:' + i.id)?.split('\n').map(t => `<span class="deed whole" data-own>${sentence(t, size)}</span>`).join(''); // the player's own words from Edit Mode
export function doingHtml(i, size = 20, most = 16) { // up to two status effects with their names, more of them as pictures
  const m = moveFor(i);
  return written(i, size) ?? doing(m).map(([what, st]) => `<span class="deed${st.length ? '' : ' whole'}">${st.length ? `<b>${what}</b>` : sentence(what, size)}${st.length > 2 ? `<span class="marks">${pictures(st, size, most)}</span>` : st.map(x => effect(x, null, size)).join('')}</span>`).join('');
}
export const plainEffect = i => ownText('effect:' + i.id) ?? doing(moveFor(i)).map(([what, st]) => [what, st.join(', ')].filter(Boolean).join(' ')).join('\n'); // the same as plain text
export function doingWords(i) { // for the filter
  const m = moveFor(i); if (!m) return helpOf(i);
  return [helpOf(i), plainEffect(i), (m.el || []).join(' and '), rangeOf(m)].filter(Boolean).join('\n');
}
export function doingTip(i) { // for whoever points at it: the text of the game, and the names of what is only there as a picture
  const m = moveFor(i); if (!m) return helpOf(i);
  return [helpOf(i), ...doing(m).filter(x => x[1].length > 2).map(x => `${x[0]} ${x[1].join(', ')}`)].filter(Boolean).join('\n');
}
// ---------------------------------------------------------------- its page: every row has its place, also when there is nothing in it
const CHANCE = 'How often it works. The Target can still evade it or be immune.';
export const POTENCY = 'How strong it is. Your Magick Power increases it. The Magick Resist of the Target lowers the damage.', ELEMENT = 'Enemies can be weak to it, take half damage, take no damage or be healed by it.', RANGE = 'Who it affects: only the Target, or everyone around the Target too.';
export const TERMS = [['MP Cost', 'How much MP it uses.'], ['Potency', POTENCY], ['Chance', CHANCE], ['Range', 'Who it affects.'],
  ['Target', 'Only the one you choose.'], ['Target AOE', 'The one you choose and everyone around it, no matter where you stand.'], ['Character AOE', 'Everyone around the one who uses it. Only enemies have such attacks.'],
  ['Distance', 'How far away the Target can be, in the same measure as the Range of weapons: a sword has 10, a bow 100. \u201cWeapon\u201d means as far as the weapon you hold.'], ['AOE Size', 'How far the area reaches around the Target, in the same measure.'],
  ['Element', ELEMENT], ['Damage', 'How much HP the Target loses.'], ['Restores HP', 'How much HP it restores.'], ['Restores MP', 'How much MP it restores.'], ['Cures', 'Harmful status effects it removes.'], ['Removes', 'Status effects it removes, helpful ones too.'], ['Gives', 'Helpful status effects it gives to the Target.'], ['Causes', 'Harmful status effects it causes to the Target, or to Yourself if it says so.'], ['Special', 'Anything else it does, and what you sacrifice for it.']];
const meaning = n => esc(TERMS.find(t => t[0] === n)[1]), GROWS = 'Scales with Magick Power';
// how the game works it out, for whoever wants to know exactly: more lines under the word they belong to
const SUM = '(2 + Magick Power x (Level + Magick Power) / 256)', EXACT = [
  [BY_LEVEL, 'Chance', ['Each Level you are above the Target adds 3%.', 'Each Level you are below the Target takes away 1%.']],
  [BY_POWER, 'Chance', ['Your Magick Power is added to it, and the Vitality of the Target is taken away from it.', 'Faith makes it 1.5x as high. Shell on the Target halves it.']],
  [[7, 11], 'Damage', [`(Potency x a random 1 to 1.125 - the Target\u2019s Magick Resist) x ${SUM}`, 'You have Faith: 1.3x', 'The Target is asleep: 1.5x', 'The Target has Shell: 0.75x', 'Fire on a Target with Oil: 3x']],
  [[4], 'Restores HP', [`Potency x a random 1 to 1.125 x ${SUM}`, 'You have Faith: 1.5x']],
  [[56], 'Chance', ['It starts at 90% and falls faster with every Hit in a row.']],
  [[43], 'Chance', ['99% minus the part of your MP you still have. The less MP you have, the better it works.']],
];
export const termsOf = i => { const m = moveFor(i); return m ? TERMS.map(([word, text, look]) => [word, [text, ...EXACT.filter(([ways, at]) => at === word && ways.includes(m.way)).flatMap(x => x[2])].join('\n'), look]) : []; };
// the rows of its page. The player can write their own words into each of them in Edit Mode, only for this one item: row:(item):(row)
export const ROWS = ['Element', 'Damage', 'Restores HP', 'Restores MP', 'Cures', 'Removes', 'Gives', 'Causes', 'Special'];
export const rowKey = (i, n) => `row:${i.id}:${n}`;
export function plainRow(i, n) { // as it is without the player's words, line by line
  const m = moveFor(i), l = sorted(m), v = l[Object.keys(NAMES).find(k => NAMES[k] === n)];
  if (n === 'Element') return (m.el || []).join(', ') || 'None';
  return v === true ? GROWS : !v || !v.length ? 'None' : STATES.includes(Object.keys(NAMES).find(k => NAMES[k] === n)) ? v.join(', ') + (l.own && n === 'Causes' ? ' on Yourself' : '') : [].concat(v).join('\n');
}
export function moveFacts(i) {
  const m = moveFor(i); if (!m) return '';
  const row = (n, v, none = 'None') => `<dt title="${meaning(n)}"${v ? '' : ' class="none"'}>${n}</dt><dd${v ? '' : ' class="none"'}>${v || none}</dd>`, marks = l => (l || []).map(x => effect(x, null, 22)).join(''), l = sorted(m);
  const lines = v => v.map(t => `<span class="fact">${esc(t)}</span>`).join('');
  const full = n => { // a row with text or status effects
    const own = ownText(rowKey(i, n)), k = Object.keys(NAMES).find(q => NAMES[q] === n), v = own ? lines(own.split('\n')) : n === 'Element' ? marks(m.el) : STATES.includes(k) ? marks(l[k]) + (l[k] && l.own ? '<span>on Yourself</span>' : '') : l[k] === true ? GROWS : l[k] ? lines([].concat(l[k])) : '';
    return `<dt title="${meaning(n)}"${v ? '' : ' class="none"'}>${n}</dt><dd data-row="${n}"${own ? ' data-own' : ''}${v ? '' : ' class="none"'}>${v || 'None'}</dd>`;
  };
  return `<div class="twin deeds"><dl class="stats">${row('MP Cost', m.mp, 0)}${row('Potency', powerOf(m), 0)}${row('Chance', chanceOf(m) ? `${chanceOf(m)}%` : 'Varies')}</dl><dl class="stats">${row('Range', rangeOf(m))}${row('Distance', distance(m), '\u2013')}${row('AOE Size', area(m), 0)}</dl></div>
    <dl class="effects deeds" data-of="${i.id}">${ROWS.map(full).join('')}</dl>`;
}
export const areaOf = area;
export { CHANCE };
export function moveBrief(i, size = 20) { // the short form, for shops
  const m = moveFor(i); if (!m) return '';
  const n = (k, v) => v ? `<span class="num"><small>${k}</small>${v}</span>` : '', named = i.act == null; // things to use up have no faces next to them: there is room for a name or two
  const say = ([what, st]) => `<span class="deed">${st.length ? esc(what) : sentence(what, size)}${named && st.length < 3 ? st.map(x => effect(x, null, size)).join('') : st.length ? `<span class="marks">${pictures(st, size, 5)}</span>` : ''}</span>`;
  return n('MP', m.mp) + n('Potency', powerOf(m)) + (m.el || []).map(x => `<span class="mk" title="${esc(x)}">${mark(x, size)}</span>`).join('') + n('AOE', area(m)) + (written(i, size) ?? (m.way === 4 ? [['Restores HP', []]] : doing(m).filter(([what]) => what !== deals(m))).map(say).join('')); // the potency and the range are there already
}
export function moveLine(i) { // the same in a few words, for plain lists
  const m = moveFor(i), h = helpOf(i);
  return esc([m?.mp ? `${m.mp} MP` : '', h].filter(Boolean).join(' \u00b7 '));
}
