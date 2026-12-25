// Things that lie on the ground and are no treasures: glints, lights, bottles. The scripts of the game place them; tools/build_data.py looked through every area for them.
import { S, had } from './store.js';

const LYING = /on the ground|^Fishing Rod by the water|^Buried/, AGAIN = new Set(['2109', '210A', '210B', '210D', '2115', '9071']); // these come back
const NAMES = { 2115: 'Sparkling Light', '210D': 'Bottle of Spirits', '210B': 'Small Phial', '906D': 'Scrap of Paper', 8094: 'Something by the Water', 9120: 'Something Buried' };
let made = null;
function all() { // [{ id, name, how, a, spots, again, done }], one for each area
  if (made) return made;
  made = [];
  for (const g of S.G.gifts) if (LYING.test(g.how)) for (const a of g.at) {
    const id = g.item || g.reward, again = AGAIN.has(id);
    made.push({ id, a, gift: g, name: NAMES[id] || 'Mysterious Glint', how: g.how, spots: g.spots?.[a] || [], again, done: () => again ? false : g.item ? had(id) > 0 : S.P.checks.includes(id) });
  }
  return made;
}
export const glints = () => all().filter(g => S.G.areas[g.a]);
export const glintsIn = a => all().filter(g => g.a === a);
