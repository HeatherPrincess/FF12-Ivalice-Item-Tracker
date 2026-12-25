// What the stream overlay can show, and where. The player gives every part a place of its own in Options, under Stream Overlay.
import { setting } from './store.js';
import { isOn } from './switches.js';

export const PARTS = [['place', 'Where You Are'], ['counts', 'Current Objective'], ['recent', 'Latest Finds'], ['seen', 'Latest Seen in Shops'], ['keys', 'Key Items to Look For'], ['chests', 'Treasures Left'], ['info', 'Info Bar']];
const STRIP = 'Covers nothing important. The game never shows texts or menus here.', CLEAR = 'Covers part of the game\u2019s menus, but never the battle display. It is hidden while you are in a shop.', FREE = 'Covers nothing, because the game gets smaller. In OBS, make the game 1560 wide and 878 high and move it to the top corner on the other side.';
export const BOTH = 'Covers nothing, because the game gets much smaller. In OBS, make the game 1200 wide and 675 high and move it to the top, between the two columns.';
// [key, name, what to know about it], from the top of the picture to the bottom
export const PLACES = [['bar-top', 'Thin Bar at the Top', STRIP], ['panel-top', 'Panel Over the Game, Top', 'Sits between the texts and the map of the game. It is hidden while you are in a shop.'], ['panel-left', 'Panel Over the Game, Left', CLEAR], ['panel-right', 'Panel Over the Game, Right', CLEAR],
  ['panel-bottom', 'Panel Over the Game, Bottom', 'Sits between the battle menu and your party, where the subtitles also appear. It is hidden while you are in a shop.'], ['column-left', 'Column Beside the Game, Left', FREE], ['column-right', 'Column Beside the Game, Right', FREE], ['bar-bottom', 'Thin Bar at the Bottom', STRIP]];
const ALL = PARTS.map(p => p[0]), FIRST = ALL.filter(k => k !== 'chests' && k !== 'info');
// the parts that are on, in order. Before the order could be chosen there was only a list of the ones that are on, without the shops
export function partsOn() {
  const own = setting('overlayParts', null), before = setting('overlay', null);
  return own ? own.filter(k => ALL.includes(k)) : before ? FIRST.filter(k => before.includes(k) || k === 'seen' && before.includes('recent')) : FIRST;
}
export const partsInOrder = () => { const on = partsOn(); return [...on, ...ALL.filter(k => !on.includes(k))].map(k => [k, PARTS.find(p => p[0] === k)[1], on.includes(k)]); };
// Where a part goes. Before each had a place of its own there was one place for all of them, and a second one next to it for some
export function placeOf(k) {
  const own = setting('overlayPlaces', {})[k];
  if (PLACES.some(p => p[0] === own)) return own;
  const first = setting('overlayPlace', 'bar-bottom'), second = setting('overlaySecond', ''), fits = second && first !== second && first.startsWith('column') === second.startsWith('column');
  return fits && setting('overlayAside', ['seen']).includes(k) && (k !== 'seen' || !setting('overlaySolo', false)) ? second : first; // alone, the goods took the main place
}
export function boxes() { // place -> [part, ...] in order, only places that hold something
  const by = new Map();
  for (const k of partsOn()) by.set(placeOf(k), [...by.get(placeOf(k)) || [], k]);
  return by;
}
// in which direction a place fills up
export const flowsOf = place => place.startsWith('bar') ? [['left', 'Left to Right'], ['right', 'Right to Left'], ['middle', 'Centered']] : [['down', 'From the Top Down'], ['up', 'From the Bottom Up']];
export const flowOf = place => { const l = flowsOf(place).map(f => f[0]), own = setting('overlayFlow', {})[place]; return l.includes(own) ? own : l[0]; };
// when a part is there: all the time, for some seconds after something new, or as long as something is the case and some seconds more
const NEWS = { place: 'Entering a New Area', recent: 'Obtaining New Items', seen: 'Seeing New Items' };
export const waysToShow = k => [['always', 'Always'], ['news', `Show when ${NEWS[k] || 'Something Changes'}, Hide After:`], ...(k === 'chests' ? [['left', 'Hide when All Treasure Obtained, Hide After:']] : k === 'seen' ? [['shop', 'Show while in a Shop, Hide After:']] : [])];
export const timing = k => { const own = setting('overlayWhen', {})[k]; if (k === 'seen' && setting('overlaySolo', false)) return ['shop', own && own[0] !== 'always' ? own[1] : 15]; return own && waysToShow(k).some(w => w[0] === own[0]) ? own : k === 'chests' ? ['left', 15] : ['always', 30]; }; // [way, seconds]. overlaySolo: from before the goods had a place of their own
export const pageTime = () => Math.min(3600, Math.max(1, +setting('overlayPage', 8) || 8)); // seconds until the next page of the goods
// Over the game, the goods of a shop have a place of their own: free in every menu of a shop, and they stay there until their time is over
export const ownPlace = inside => partsOn().includes('seen') && placeOf('seen').startsWith('panel') && (inside || timing('seen')[0] === 'shop' && !isOn('overlayRest'));
