// The six places where somebody joins the party. A randomizer may have shuffled who joins where. The app only tells who it is once that character is in the party.
import { S, openWorld, randomized, isDone, status, waysTo, had, label, areaOpen, esc } from './store.js';
import { check, req } from './logic.js';
import { PEOPLE, party, justFace } from './party.js';
import { icon } from './icons.js';
import { areaName } from './words.js';

// by the number of who joins there in the original game: the area, the spot in it, what it takes, what to do, and the area to go to for it if that is another one.
// proof: a reward that comes with them. keys: the Key Items it is about. Read from the scripts of these areas
const JOINS = [
  { start: true, req: '', say: 'You start the game with this Character.' },
  { area: 'rsn_y01', req: 'AND(I(Dreadnought Leviathan)|I(8076))', keys: ['8076'], say: 'Open Brig No. 1 on the Leviathan with the No. 1 Brig Key.' },
  { area: 'grm_a04', to: 'rrp_a04', req: 'I(Royal Palace)', keys: ['8080'], say: 'Reach Treasure Room No. 8 in the Royal Palace. Two Characters join you right after, in the Garamsythe Waterway.' },
  { area: 'grm_a04', to: 'rrp_a04', req: 'I(Royal Palace)', keys: ['8080'], say: 'Reach Treasure Room No. 8 in the Royal Palace. Two Characters join you right after, in the Garamsythe Waterway.' },
  { area: 'slm_a01', pos: [47, 117.4], req: 'I(8075)', keys: ['8075'], proof: '911E', say: 'Give the Sword of the Order to Balzac in Lowtown.' },
  { area: 'sav_b01', pos: [30.5, 53.6], req: '', proof: '9002', say: 'Talk to Masyua in the Nomad Village.', also: 'If you go to the Leviathan first, this Character joins you there instead.' },
];
// who joins at each of them, by number. Null: the seed's files are not there, so nobody can say
export const order = () => S.seed.order || (randomized() ? null : [0, 1, 2, 3, 4, 5]);
export function member(slot) { // { slot, name, title, place, status, who: their number once they are in the party, ... }
  const j = JOINS[slot], l = order(), here = party().map(p => p.c), who = l && here.includes(l[slot]) ? l[slot] : null;
  const done = who != null || j.start && here.length > 0 || !!j.proof && isDone({ id: j.proof });
  return { ...j, slot, who, name: PEOPLE[slot], title: `The Original Place Where ${PEOPLE[slot]} Is`, place: j.start ? 'Start of the Game' : areaName(j.area), status: done ? 'done' : j.start ? 'locked' : check(req(j.req), S.w) ? 'open' : 'locked' };
}
const TURN = [0, 5, 3, 2, 4, 1]; // in the order one meets them: Vaan, Penelo, Balthier and Fran, Basch, Ashe
export const members = () => openWorld() ? TURN.map(member) : [];
export const memberRows = () => members().map(m => ({ key: 'p:' + m.slot, m, status: m.status, text: m.title, place: m.place, region: m.area ? S.G.areas[m.area].home : null, req: m.req, words: [m.say, m.who != null ? PEOPLE[m.who] : ''].join(' '), go: 'member:' + m.slot }));

const bust = c => c == null ? '<i class="bust unknown">?</i>' : `<i class="bust" style="--c:${c}"></i>`, round = c => c == null ? '<i class="face nobody">?</i>' : justFace(c, 24);
const swap = m => `<span class="swap"><span>${bust(m.slot)}<b>${m.name}${round(m.slot)}</b></span><i class="to"></i><span>${bust(m.who)}<b>${m.who == null ? 'Unknown' : PEOPLE[m.who]}${round(m.who)}</b></span></span>`;
const lacking = m => m.status === 'done' ? [] : [...new Map([...(m.keys || []).map(i => [i, 1]), ...(waysTo(m.req).filter(w => w.need.size)[0]?.need || [])])];
const needs = m => { const l = lacking(m); return l.length ? l.map(([i, n]) => `<span class="want${had(i) >= n ? ' has' : ''}">${S.G.items[i] ? icon(S.G.items[i], 22) : PEOPLE.includes(i) ? justFace(PEOPLE.indexOf(i), 22) : ''}${esc(label(i))}${n > 1 ? ` \u00d7${n}` : ''}</span>`).join('') : '<span class="want has">Nothing</span>'; };
const WORD = { done: 'Recruited', open: 'Can Be Done Now', locked: 'Not Possible Yet' };
export const stateOf = m => m.start && m.status !== 'done' ? '' : WORD[m.status];
export const memberCard = (r, sel) => { const m = r.m; return `<button class="mate ${m.status}" data-go="${r.go}" ${r.go === sel ? 'aria-current="true"' : ''}><span class="top"><b>${esc(m.title)}</b><em>${stateOf(m)}</em></span>${swap(m)}<span class="about"><b>Place</b><span>${esc(m.place)}</span><b>What to Do</b><span>${esc(m.say)}</span>${m.status === 'done' ? '' : `<b>You Need</b><span class="wants">${needs(m)}</span>`}</span></button>`; };
export function memberPage(slot, { h, sec, btn, link, needs, howTo }) {
  const m = member(slot), to = m.to || m.area;
  return h(m.title, m.start ? 'At the Start of the Game' : link('area', m.area, areaName(m.area)))
    + (m.start ? '' : `<p>${btn('focus:' + m.area, 'Show on Map')}</p>`) + `<div class="mate-page">${swap(m)}</div>` + (stateOf(m) ? `<p class="lead">${stateOf(m)}</p>` : '')
    + (m.who == null ? `<p class="dim">${order() ? 'Who joins you here is shown once they are in your Party.' : S.seedInfo.root ? 'Close the app and start it again once. After that it can show who joined you here.' : 'The app cannot tell who joins you here without the files your randomizer made. See Options.'}</p>` : '')
    + sec('What to Do', `<p>${esc(m.say)}</p>` + (m.also && m.status !== 'done' ? `<p class="dim">${esc(m.also)}</p>` : ''))
    + (m.status === 'done' || m.start ? '' : sec('What You Need', needs(m.req) || '<p class="dim">Nothing. It is open from the start.</p>') + howTo(to, m.to ? null : m.pos || null, areaOpen(to) ? '' : m.req, m.to ? `How to Get to ${areaName(to)}` : 'How to Get Here'));
}
