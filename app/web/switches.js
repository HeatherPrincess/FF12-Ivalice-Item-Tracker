// Every checkbox that decides what the app shows. Each one stands where it is needed, and all of them together in Options.
import { cap } from './caps.js';
import { S, setting, isRevealed, randomized, openWorld, chestsKnown, esc } from './store.js';

const hasHints = () => randomized() && !!S.seed.hints;
// [key, where it belongs, text, on by itself?, more]. under: only counts together with that one, which stands above it; reveal: counts for this playthrough only, as it gives something away; sure: asks once more; instead: turns that one off; when: only makes sense then
const ALL = [
  ['follow', 'Map', 'Follow Me on the Map', () => true, { full: 'Follow me: the map moves along when I enter another place' }],
  ['corner', 'Map', 'Show the Latest Loot on the Map', () => true, {}],
  ['hoardbox', 'Map', 'Show the treasure loot of where I am on the map', () => true, {}],
  ['shopswap', 'Details Page', 'Open the page of a merchant as soon as I talk to them', () => true, {}],
  ['shopback', 'Details Page', 'Go back to the page from before when I leave the shop', () => true, {}],
  ['lookback', 'Details Page', 'Go back to the page from before when I close the menu I looked something up in', () => true, {}],
  ['sidewho', 'Details Page', 'Show who can use an item in a small box next to its page', () => true, {}],
  ['sidegoods', 'Details Page', 'Show the Items and Magicks of a shop in a small box next to its page', () => true, {}],
  ['hintmarks', 'Details Page', 'Show the Small (?) That Explain Things', () => true, {}],
  ['newitem', 'Details Page', 'Show an Item for a Few Seconds When I Find It for the First Time', () => true, {}],
  ['newitemall', 'Details Page', 'Also Show It When I Find Another One, Like a Second Potion', () => false, { under: 'newitem' }],
  ['lookItem', 'While You Play', 'Items in Shops and Menus', () => true, { full: 'Open the page of an item when I press the button in a shop or a menu' }],
  ['lookFoe', 'While You Play', 'Enemies I Target', () => true, { full: 'Open the page of an enemy when I press the button while I target it' }],
  ['followItem', 'While You Play', 'Show the item I highlight in the menus of the game right away', () => false, { full: 'Show the item I highlight in the menus of the game right away, without a button' }],
  ['followFoe', 'While You Play', 'Show the Enemy I Target Right Away', () => false, { full: 'Show the enemy I target right away, without a button' }],
  ['been', 'Treasures', 'Show Treasure Contents of Places I Have Visited', () => false, { reveal: true, sure: () => isOn('hoards') ? '' : 'This also gives away the Key Items in treasures of places you have been to. Really show them?', instead: 'hoards', when: chestsKnown }],
  ['hoards', 'Treasures', 'Show All Treasure Contents on the Map', () => false, { reveal: true, sure: 'This gives away what is in every treasure, Key Items too. Really show it?', when: chestsKnown }],
  ['stats', 'Items', 'Show stats and passives of ones I have not found', () => false, { reveal: true, sure: 'This gives away the stats and passives of every Weapon, Armor and Accessory in this seed. Really show them?', when: randomized }],
  ['foeloot', 'Enemies and Bosses', 'Show What They Carry', () => !randomized(), { sure: () => randomized() ? 'This gives away what every enemy and boss you meet carries. Really show it?' : '' }],
  ['ownodds', 'Enemies and Bosses', 'Always show the real chances of the game, even with mods that change them', () => false, { full: 'Always show the real chances of the game for drops, Steal and Shades of Black, even with mods that change them' }],
  ['middle', 'Enemies and Bosses', 'Show the Middle Value, Not Lowest to Highest', () => true, {}],
  ['allfoes', 'Enemies and Bosses', 'Show Ones I Have Not Met', () => false, { sure: 'This gives away the name and stats of every enemy. Really show them?', full: 'Show Enemies I Have Not Met' }],
  ['weak', 'Enemies and Bosses', 'Show Weaknesses in the List', () => true, { full: 'Show Weaknesses in the List of Enemies' }],
  ['libra', 'Enemies and Bosses', 'Show Weaknesses and Attacks Only Once I Have Libra', () => false, {}],
  ['allbosses', 'Enemies and Bosses', 'Show the Names of Ones I Have Not Met', () => openWorld(), { sure: 'This gives away every boss of the game. Really show them?', full: 'Show the Names of Bosses I Have Not Met' }],
  ['bazaar', 'Bazaar', 'Show What the Recipes Give Before I Buy Them', () => false, { reveal: true, sure: 'This gives away what every recipe in the Bazaar gives. Really show it?', when: randomized }],
  ['farm', 'Bazaar', 'Show Where I Can Get Missing Loot', () => true, { full: 'Show where I can get missing loot, once I have been there' }],
  ['moogles', 'Hints', 'Show the Moogles on the Map', () => true, { when: hasHints }],
  ['hints', 'Hints', 'Show Every Hint, Also Ones I Have Not Heard', () => false, { reveal: true, sure: 'This gives away every Hint of the Moogles, also about Key Items. Really show them?', when: hasHints }],
  ['hours', 'Playthroughs', 'Show the Hours Played', () => true, {}],
  ['overlayRest', 'Stream Overlay', 'Show the hidden Overlays again as soon as I leave a shop', () => false, {}],
  ['overlayLine', 'Stream Overlay', 'Hide the Golden Line on Thin Bars', () => false, {}],
  ['overlayPercent', 'Stream Overlay', 'Show my progress in percent next to the Current Objective', () => false, {}],
  ['overlaySteps', 'Stream Overlay', 'Show the needed Key Items below the Current Objective', () => false, {}],
  ['updates', 'About', 'Look for a New Version Whenever the App Starts', () => false, {}],
];
const find = k => ALL.find(s => s[0] === k);
export const isOn = k => { const s = find(k); return !!S.P && (s[4].reveal ? isRevealed(k) : setting(k, s[3]())); };
const one = (k, on) => find(k)[4].reveal ? [on ? 'add' : 'remove', 'revealed', k] : ['set', 'settings', k, on];
export const change = (k, on) => [one(k, on), ...(on && find(k)[4].instead ? [one(find(k)[4].instead, false)] : [])]; // for patch()
export const question = k => { const q = find(k)[4].sure; return typeof q === 'function' ? q() : q; };
export const tick = (k, full) => { const s = find(k); return `<label class="choice${s[4].under ? ' sub' : ''}"><input type="checkbox" data-switch="${k}" ${isOn(k) ? 'checked' : ''}> ${esc(cap(full && s[4].full || s[2]))}</label>`; };
export const refreshTicks = root => root.querySelectorAll('[data-switch]').forEach(b => { b.checked = isOn(b.dataset.switch); });
// all of them, by where they belong
export function everySwitch() {
  const by = new Map();
  for (const [k, group, , , more] of ALL) if (!more.when || more.when()) by.set(group, [...by.get(group) || [], tick(k, true)]);
  return [...by].map(([group, l]) => `<div class="group"><h3>${group}</h3><div class="ticks one">${l.join('')}</div></div>`).join('');
}
