// How likely an enemy is to leave something behind, in percent.
import { S } from './store.js';
import { isOn } from './switches.js';

// for each chain level 0 to 3 and each kind of drop: [chance, of 100 such drops how many are 1, 2, 3 and 4 pieces]
const ORIGINAL = [[[40, 100, 0, 0, 0], [25, 100, 0, 0, 0], [3, 100, 0, 0, 0], [1, 100, 0, 0, 0]], [[45, 65, 35, 0, 0], [30, 70, 30, 0, 0], [6, 100, 0, 0, 0], [2, 100, 0, 0, 0]],
  [[50, 30, 50, 20, 0], [35, 40, 50, 10, 0], [8, 80, 20, 0, 0], [3, 95, 5, 0, 0]], [[55, 0, 60, 30, 10], [40, 0, 80, 15, 5], [12, 60, 25, 10, 5], [5, 90, 10, 0, 0]]];
const table = () => S.seed.chances || S.G.chances || ORIGINAL;
// The game tries the rare item first (3 of 100), then the uncommon one (10 of 100) and then the common one (55 of 100), and stops at the first success.
// Thief's Cuffs try 80, 30 and 6 of 100 separately, so all three items can come at once.
const STEAL = [48, 9.7, 3], CUFFS = [80, 30, 6], POACH = [95, 5];

// what the running game says about the chain and about mods that change the loot; the mods are remembered while the game is closed
let kept = null;
export function lootNow() {
  const now = S.live.data?.loot;
  if (now) {
    const mods = JSON.stringify({ stealAll: !!now.stealAll, dropAll: !!now.dropAll, alwaysChain: !!now.alwaysChain, forge: !!now.forge, blocked: !!now.blocked, shades: now.shades });
    if (mods !== kept) try { localStorage.lootMods = kept = mods; } catch { kept = mods; }
    return now;
  }
  try { return JSON.parse(kept ??= localStorage.lootMods || '{}'); } catch { return {}; }
}

// for the tables: the same, but as if there were no such mods when the player wants to see what the game itself would give
export const oddsNow = () => isOn('ownodds') ? { ...lootNow(), stealAll: false, dropAll: false, alwaysChain: false } : lootNow();
export const slot = how => +how.split(':')[0].slice(-1);
const pieces = q => q.slice(1).map((n, i) => [n, i + 1]).filter(x => x[0]);
// [[percent, how many pieces], ...] for the chain levels 0 to 3
export function drops(how) {
  if (oddsNow().dropAll || how === 'drop4') return [0, 1, 2, 3].map(() => [100, '']);
  return table().map(l => l[slot(how)]).map(q => [q[0], pieces(q).map(([n, i]) => pieces(q).length > 1 ? `${n}%: ${i} Piece${i > 1 ? 's' : ''}` : `${i} Piece${i > 1 ? 's' : ''}`).join(', ')]);
}
export const steals = (how, odds = oddsNow()) => odds.stealAll ? [100, 100] : [STEAL[slot(how)], CUFFS[slot(how)]];
export const poaches = how => [POACH[slot(how)]];

// What Shades of Black casts: the game picks one of its Black Magicks, each as likely as the next, unless a mod has a list of its own. [[action, percent], ...]
const SHADES = [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 35, 57, 59, 60, 61, 62, 63, 64, 65];
const ownShades = () => (S.seed.shades || S.G.shades || SHADES).map((i, _, l) => [i, 100 / l.length]);
const same = (a, b) => a.length === b.length && a.every(([i, n]) => b.some(([j, m]) => i === j && Math.abs(n - m) < .05));
export const isBlack = i => i === 34 || SHADES.includes(i) || (S.seed.shades || S.G.shades || []).includes(i); // 34: Ardor, which the game itself leaves out
export const shadesNow = () => { const mod = lootNow().shades; return mod?.length && !isOn('ownodds') ? mod : ownShades(); };
// Mods that change how a Technick works, for the yellow box on its page: [title, what they change]. Null: none
const CHANGES = 'You Have a Mod That Changes How This Technick Works', OPTIONS = '<button class="link" data-act="shows:">Options \u2192 Show and Hide</button>';
const now = 'The description of it has changed accordingly.', real = ` If you want to see the real chances of the game, go to ${OPTIONS}.`, asChosen = `You still see the real chances of the game here, as you chose in ${OPTIONS}.`;
export function modOf(way) { // way: the rule of the Technick on its own page; 'steal' and 'drop' on the page of an enemy
  const l = lootNow(), above = `The chances above have changed accordingly.${real}`;
  if (way === 'drop') return isOn('ownodds') ? l.dropAll || l.alwaysChain ? ['You Have a Mod That Changes These Chances', asChosen] : null : l.dropAll ? ['You Have a Mod That Makes Enemies Drop Everything They Carry', above] : null;
  if (way === 'steal' && l.stealAll) return ['You Have a Mod That Gives You All the Items When Stealing', isOn('ownodds') ? asChosen : above];
  if (way === 39 && l.shades) return [CHANGES, !l.shades.length ? 'The app cannot read what it casts now. The description of it is the one of the game itself.'
    : 'It is The Insurgent\u2019s Curated Shades. ' + (same(l.shades, ownShades()) ? 'Right now it is set to the same chances as the game itself, so nothing is different.' : isOn('ownodds') ? asChosen : now + real)];
  if (way === 49 && l.stealAll) return [CHANGES, 'It gives you all the items when Stealing. ' + (isOn('ownodds') ? asChosen : now + real)];
  if ((way === 49 || way === 'steal') && l.forge) return ['You Have a Mod That Has Its Own Rules for Stealing', `It is The Insurgent\u2019s Forge. It uses the same chances as the game itself, so nothing is different.${l.blocked ? ' Because of it, the mod that gives you all the items when Stealing does nothing.' : ''}`];
  return null;
}
export const modBox = way => { const m = modOf(way); return m ? `<div class="note modded"><i class="warn" aria-hidden="true"></i><div><b>${m[0]}</b><p>${m[1]}</p></div></div>` : ''; };
export const between = l => { const a = Math.min(...l), b = Math.max(...l); return a === b ? `${a}%` : `${a}\u2013${b}%`; };
