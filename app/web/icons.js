// Item icons, both sets from the game: the small ones in front of item names (icons.png) and the licence board artwork (licenses.png, 1024 x 2048).
import { S, setting } from './store.js';
const at = (x, y, s = 100) => [x, y, s];
const W = (c, r) => at(2 + c * 106.5, 482 + r * 106.5, 98);
const KIND = {
  Sword: W(1, 0), Greatsword: W(4, 0), Katana: W(0, 1), 'Ninja Sword': W(1, 1), Spear: W(3, 1), Pole: W(5, 1), Bow: W(7, 1), Crossbow: W(0, 2), Gun: W(2, 2), Axe: W(3, 2), Hammer: W(6, 2),
  Dagger: W(4, 2), Rod: W(0, 3), Staff: W(1, 3), Mace: W(7, 2), Measure: W(2, 3), 'Hand-bomb': W(3, 3), Arrows: W(7, 1), Bolts: W(0, 2), Shot: W(2, 2), Bombs: W(3, 3),
  Shield: at(334, 1612, 86), 'Light Helm': at(580, 2, 90), 'Mystic Helm': at(484, 2, 90), 'Heavy Helm': at(586, 292, 82), 'Light Armor': at(580, 2, 90), 'Mystic Armor': at(484, 2, 90), 'Heavy Armor': at(586, 292, 82),
  Accessory: at(676, 0, 96), Key: at(868, 0, 100), Item: at(420, 1702, 86), Loot: at(420, 1614, 86), Technick: at(482, 288, 96), Esper: at(18, 1030, 112), White: at(386, 192, 92), Black: at(480, 192, 92), Time: at(576, 192, 92), Green: at(672, 192, 92), Arcane: at(768, 192, 92),
};
export function kindOf(i) {
  if (i.stats) return i.stats.type;
  if (i.cat === 'Key' || i.cat === 'Map') return 'Key';
  if (i.cat === 'Esper') return 'Esper';
  if (i.cat === 'Ability') {
    if (i.id.startsWith('4')) return 'Technick';
    const family = (S.G.licenses[i.license]?.name || '').split(' ')[0];
    return KIND[family] ? family : 'Arcane';
  }
  return i.cat === 'Loot' ? 'Loot' : 'Item';
}
// numbers in icons.png: 46 pixels each, 20 in a row, counted from 1. Gear carries its own number.
const SMALL = { Key: 69, Loot: 70, Item: 38, White: 44, Black: 45, Time: 46, Green: 47, Arcane: 48, Technick: 52, Esper: 58 };
export function icon(i, size = 28) {
  if (setting('icons', 'game') === 'game') {
    const n = (i.icon || (i.cat === 'Gambit' ? 57 : SMALL[kindOf(i)] || 38)) - 1, k = size / 46;
    return `<span class="ico small" style="width:${size}px;height:${size}px;background-size:${930 * k}px ${184 * k}px;background-position:${-(n % 20) * size}px ${-Math.floor(n / 20) * size}px"></span>`;
  }
  const [x, y, s] = KIND[kindOf(i)] || KIND.Item, k = size / s;
  return `<span class="ico" style="width:${size}px;height:${size}px;background-size:${1024 * k}px ${2048 * k}px;background-position:${-x * k}px ${-y * k}px"></span>`;
}
// the picture the game shows for weapons, armor and accessories
export const portrait = i => i.pic && setting('icons', 'game') === 'game' ? `<span class="portrait"><img src="img/gear/${i.id}.png" alt="" width="64" height="96"></span>` : icon(i, 52);
// the squares of the game's own menus (kinds.png, 60 x 54 pixels each), one for every kind of action and no two alike
const SQUARES = ['Attacks', 'Attack Magick', 'Healing', 'Buffs', 'Hindering Magick', 'Technicks', 'Items Used', 'Mist (Quickenings)', 'Concurrences', 'Espers Called', 'What Espers Did'];
export const DEEDS = { attack: 'Attacks', mist: 'Mist (Quickenings)', chain: 'Concurrences', summon: 'Espers Called', esper: 'What Espers Did', item: 'Items Used' };
export const square = (name, high = 28) => { const n = SQUARES.indexOf(name), wide = high * 60 / 54; return n < 0 ? '' : `<span class="square" title="${name}" style="width:${wide}px;height:${high}px;background-size:${wide * SQUARES.length}px ${high}px;background-position:${-n * wide}px 0"></span>`; };
// the signs of the game's own maps: what kind of shop it is
export const SIGNS = ['Weapons', 'Armor', 'Items', 'Magicks', 'Technicks', 'Gambits', 'Mixed Goods'];
export const sign = (n, size = 28) => `<span class="sign" role="img" aria-label="${SIGNS[n]}" title="${SIGNS[n]}" style="width:${size}px;height:${size}px;background-size:${size * SIGNS.length}px ${size}px;background-position:${-n * size}px 0"></span>`;