// Who is in the party, and who of them can use an item: now, because they learned its license, or later, because it is on one of their license boards.
import { S, licenses, randomized, esc } from './store.js';

export const PEOPLE = ['Vaan', 'Ashe', 'Fran', 'Balthier', 'Basch', 'Penelo']; // by the number the game gives them, also the order in faces.png
export const JOBS = ['White Mage', 'Uhlan', 'Machinist', 'Red Battlemage', 'Knight', 'Monk', 'Time Battlemage', 'Foebreaker', 'Archer', 'Black Mage', 'Bushi', 'Shikari'];
export const party = () => (S.live.data?.party?.length ? S.live.data : S.P.last).party || []; // the game is closed: as it was last

// a randomizer gives the jobs new names, such as WHM-BWR (A), short for White Mage-Brawler; the letter is the license board
export const jobName = j => S.seed.jobs?.[JOBS.indexOf(j)]?.[0] || j;
export const jobTip = j => S.seed.jobs?.[JOBS.indexOf(j)]?.[1] || '';
export const jobWords = j => `${jobName(j)} ${jobTip(j)}`;
export const jobChip = j => `<span title="${esc(jobTip(j))}">${esc(jobName(j))}</span>`;
export const letters = l => l.jobs.length && l.jobs.length < 12 ? ` (${l.jobs.map(j => String.fromCharCode(65 + JOBS.indexOf(j))).sort().join('')})` : ''; // like in the game's shops: Rods 2 (EJL)

const boardsKnown = () => !randomized() || !!S.seedInfo.root; // without the randomizer's files nobody can say what is on a board
// -> [{ c, name, jobs, state: 'now' | 'later' | 'never' | 'unsure', license }], one for everybody in the party; null for things that nobody needs a license for
export function users(i) {
  const gear = i.id[0] === '1';
  if (!gear && i.act == null) return null;
  const l = licenses(i);
  return party().map(p => {
    const jobs = p.boards.map(b => JOBS[b]), learned = l.find(x => p.learned.includes(x.id)), can = l.filter(x => x.jobs.some(j => jobs.includes(j))).sort((a, b) => a.lp - b.lp)[0];
    return { c: p.c, name: PEOPLE[p.c], jobs, license: learned || can, state: learned || gear && !l.length ? 'now' : !boardsKnown() ? 'unsure' : can ? 'later' : 'never' };
  });
}
export const canSay = u => u.state === 'away' ? `${u.name} has not joined the Party yet` : u.state === 'now' ? `${u.name} can use it` : u.state === 'later' ? `${u.name} can learn it: ${u.license.name}, ${u.license.lp} LP` : u.state === 'never' ? u.jobs.length ? `Not on ${u.name}'s License Board` : `${u.name} has no License Board yet` : `${u.name} has not learned it`;
export const LICENSE_HINT = 'Click on a Character to see this square on their License Board, and the cheapest way to it.\n\nA green ring means the Character has learned it. A lit up Character without the ring can still learn it: on the right is the LP it takes, together with all the squares on the way.\n\nA greyed out Character does not have it on their License Board, or has not joined the Party yet.';
export const face = (u, size) => `<i class="face ${u.state}" role="img" aria-label="${esc(canSay(u))}" title="${esc(canSay(u))}" style="--c:${u.c};--f:${size}px"></i>`;
export const justFace = (c, size) => `<i class="face" aria-hidden="true" style="--c:${c};--f:${size}px"></i>`; // next to their name
// everybody, in the order of their numbers, with what users() says about them; those who have not joined yet are 'away'
export const everybody = l => PEOPLE.map((name, c) => l.find(u => u.c === c) || { c, name, jobs: [], state: 'away' });
// small faces for lists: the same line as on the page of an item
export const faces = i => { const l = users(i); return `<span class="k-who">${l?.length ? everybody(l).map(u => face(u, 18)).join('') : ''}</span>`; };
export function roomFor(list) { // a column for them, once there is a party
  list.toggleAttribute('data-who', party().length > 0);
  return party().length;
}
// to sort by; everybody may use arrows and the like, which says nothing about the bow they need
export const usable = i => i.stats?.kind === 'ammo' ? 1 : (users(i) || []).reduce((n, u) => n + (u.state === 'now' ? 10 : u.state === 'later' ? 1 : 0), 0);
export const usersHint = what => `Click on a Character to see the exact square on the License Board needed to use this ${what}, and the cheapest way to it.\n\nA green ring means the Character can use it now. A lit up Character without the ring can still learn it. A greyed out Character cannot use it, or has not joined the Party yet.\n\n(You can turn these off in the Option settings under Show and Hide under the Details Page header.)`;
// for the item's page: always all six in one line, so that nothing moves. Of those who have not joined yet it says nothing but that
export function userLine(i) {
  const l = users(i);
  return l?.length ? `<div class="who">${everybody(l).map(u => u.jobs.length ? `<button data-act="board:${u.c}:${u.license?.id ?? ''}">${face(u, 38)}</button>` : `<span>${face(u, 38)}</span>`).join('')}</div>` : '';
}
