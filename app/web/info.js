// The info bar: a line in the player's own words about this run, for example which difficulty was chosen, and the facts they want next to it.
import { S, setting, randomized, looking, hereNow, runName, esc } from './store.js';
import { percent, tally, objective, ownObjective } from './goals.js';
import { treasureCount } from './treasures.js';
import { playTime, spent, areaName } from './words.js';

export const ownInfo = () => (S.P?.notes.info || '').trim();
const num = n => n.toLocaleString('en-US'), part = ([n, of]) => `${num(n)}/${num(of)}`, share = g => { const t = tally(g); return part([t.n, t.of]); };
// [key, name in the options, small word in front, what it says now ('' = nothing yet), when it makes sense]
const PIECES = [
  ['own', 'Your Own Words'],
  ['version', 'Randomizer Version', 'Randomizer', () => S.seedInfo.version, randomized],
  ['seed', 'Seed Number', 'Seed', () => S.seedInfo.number, randomized],
  ['done', 'Progress in Percent', 'Progress', () => percent() + '%'],
  ['time', 'Hours Played', 'Played', () => playTime(spent())],
  ['saved', 'Hours in Your Save', 'In the Save', () => playTime(S.P.clock)],
  ['goal', 'Current Objective', 'Objective', () => ownObjective() || objective()],
  ['place', 'Where You Are', 'Area', () => hereNow() ? areaName(hereNow()) : ''],
  ['gil', 'Gil', 'Gil', () => !looking() && S.live.data?.gil != null ? num(S.live.data.gil) : ''],
  ['foes', 'Enemies Defeated', 'Defeated', () => { const n = Object.values(S.P.foes || {}).reduce((sum, f) => sum + f[0], 0); return n ? num(n) : ''; }],
  ['bosses', 'Bosses Defeated', 'Bosses', () => share('bosses')],
  ['espers', 'Espers Defeated', 'Espers', () => share('espers')],
  ['hunts', 'Hunts Completed', 'Hunts', () => share('hunts')],
  ['chests', 'Treasures Opened', 'Treasures', () => part(treasureCount())],
  ['rewards', 'Rewards Collected', 'Rewards', () => share('rewards')],
  ['run', 'Name of the Playthrough', 'Playthrough', () => runName(S.run)],
];
const fits = p => !p[4] || p[4]();
// the ones that are on, in order. Before the order could be chosen there were four switches
const BEFORE = [['version', 'infoVersion'], ['seed', 'infoSeed'], ['done', 'infoDone'], ['time', 'infoTime']];
export const piecesOn = () => (setting('infoShows', null) || ['own', ...BEFORE.filter(([, k]) => setting(k, false)).map(b => b[0])]).filter(k => PIECES.some(p => p[0] === k));
export const piecesInOrder = () => { const on = piecesOn(); return [...on.map(k => PIECES.find(p => p[0] === k)), ...PIECES.filter(p => !on.includes(p[0]))].map(p => [p[0], p[1], on.includes(p[0]), fits(p)]); };
// "Difficulty: Hopeless | Shops: random" -> two parts, each with a small word in front
const words = own => own.split('|').map(t => t.trim()).filter(Boolean).map(t => { const m = t.match(/^([^:]{1,40}):\s+(.+)$/); return m ? [m[1], m[2]] : ['', t]; });
export function piece(k, own = ownInfo()) { // -> [[small word, what it says], ...]
  if (k === 'own') return words(own);
  const p = PIECES.find(x => x[0] === k), says = p && fits(p) && p[3]();
  return says ? [[p[2], says]] : [];
}
export const infoParts = (on = piecesOn(), own = ownInfo()) => on.flatMap(k => piece(k, own));
export const infoHtml = (l = infoParts()) => l.map(([k, v]) => `<span>${k ? `<small>${esc(k)}</small> ` : ''}${esc(v)}</span>`).join('');
// where the app's own line stands, and in which direction it is written
export const INFO_PLACES = [['bottom', 'At the Bottom'], ['top', 'At the Top'], ['off', 'Nowhere']];
export const infoFlows = at => [['left', 'Left to Right'], ['right', 'Right to Left'], ...(at === 'top' ? [['middle', 'Centered']] : [])];
export const infoFlow = (at, own = setting('infoFlow', '')) => infoFlows(at).some(f => f[0] === own) ? own : at === 'top' ? 'middle' : 'left';
