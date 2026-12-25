// The small window on the map below the latest loot: what is in the treasures of the place you are in.
import { S, hereNow, looking, setting, chestsOf, chestsKnown, chestOpened, chestNeed, hoardShown, itemStats, statsAreReal, esc } from './store.js';
import { icon } from './icons.js';
import { brief } from './effects.js';
import { insides } from './treasures.js';
import { isOn, tick } from './switches.js';

const box = document.getElementById('hoard');
let last = null, drawn = ''; // last: [playthrough, area]; it stays while the game loads something or is closed

function ware(id, armlet) { // one item: its name, and its stats in small letters below
  const i = S.G.items[id], s = i.stats && statsAreReal() ? brief(itemStats(i), 16) : '', tag = armlet ? '<span class="needs">Armlet</span>' : '';
  return `<span class="ware"${armlet ? ' title="Only with the Diamond Armlet on"' : ''}>${icon(i, 24)}<span class="nm">${esc(i.name)}</span>${tag || s ? `<span class="brief small">${tag}${s}</span>` : ''}</span>`;
}
const kind = id => { const { cat, stats } = S.G.items[id] || {}; return cat === 'Key' || cat === 'Esper' ? 0 : stats ? 1 : cat === 'Ability' ? 2 : 3; }; // key items and espers, gear, magicks and technicks, the rest; gil comes last
const rank = c => c.gilChance < 100 ? Math.min(...[...c.items, ...c.rare].map(kind)) : 9;
function row(a, { c, i }) {
  const { items, gil, armlet } = insides(c), far = !chestNeed(a, c);
  return `<button class="chest${far ? ' far' : ''}" data-go="chest:${a}:${i}" title="Treasure ${i + 1}${far ? '. You cannot reach it yet' : ''}">${items.map(x => ware(x)).join('')}${gil ? `<span class="ware"><i class="gilpic"></i><span class="nm">${items.length ? `or ${gil}` : gil[0].toUpperCase() + gil.slice(1)}</span></span>` : ''}${armlet.map(x => ware(x, true)).join('')}</button>`;
}
export function renderHoard() {
  const here = hereNow();
  if (S.live.data) last = here ? [S.run, here] : null;
  const a = S.P && !looking() && last?.[0] === S.run ? last[1] : null;
  const all = a ? chestsOf(a).map((c, i) => ({ c, i, open: c.flag !== 255 && !!chestOpened(a, c) })) : [], left = all.filter(t => !t.open); // some come back, those are never done
  box.hidden = !all.length || !isOn('hoardbox');
  if (box.hidden) return;
  const shut = setting('hoardFolded', false), n = all.length;
  const count = !left.length ? n > 1 ? `All ${n} Opened` : 'Opened' : all.every(t => t.c.flag === 255) ? `${n} Treasure${n > 1 ? 's' : ''}` : `${left.length} of ${n} Left`;
  const rows = !left.length ? '' : hoardShown(a) ? `<div class="rows">${left.sort((x, y) => rank(x.c) - rank(y.c) || y.c.gil[0] - x.c.gil[0]).map(t => row(a, t)).join('')}</div>` : chestsKnown() ? `<div class="ask"><p class="dim">Hidden so nothing is spoiled.</p>${tick('been')}</div>` : '';
  const html = `<button class="bar" data-act="fold:hoardFolded" aria-expanded="${!shut}" title="${shut ? 'Click to Open' : 'Click to Fold'}"><span>Treasure Loot</span><i></i></button>` + (shut ? '' : `<p class="spot"><span>${esc(S.G.areas[a].name || 'Unnamed Place')}</span><em>${count}</em></p>${rows}`);
  if (html === drawn) return;
  const top = box.querySelector('.rows')?.scrollTop || 0;
  drawn = html; box.innerHTML = html;
  if (box.dataset.area === a && top) box.querySelector('.rows')?.scrollTo(0, top);
  box.dataset.area = a;
}
