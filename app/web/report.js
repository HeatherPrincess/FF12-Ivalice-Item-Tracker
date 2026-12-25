// Options > Report: the lines that help to find a bug, and where to send them. Nothing is sent from here: the player copies the lines, or opens a page that has them filled in.
import { esc } from './store.js';

const troubles = new Map(); // errors of this page since it was opened: how often
const note = text => { const t = String(text).replace(/https?:\/\/[^\s/]+\//g, '').replace(/\s+/g, ' ').slice(0, 300); if (troubles.has(t) || troubles.size < 8) troubles.set(t, (troubles.get(t) || 0) + 1); };
addEventListener('error', e => { if (e.message && !e.message.startsWith('ResizeObserver')) note(`${e.message}, ${(e.filename || '').split('/').pop()} ${e.lineno}`); });
addEventListener('unhandledrejection', e => note(`${e.reason?.message || e.reason}${(e.reason?.stack || '').split('\n').map(l => l.match(/([\w-]+\.js):(\d+)/)).filter(Boolean).slice(0, 2).map(m => `, ${m[1]} ${m[2]}`).join('')}`));

async function lines() {
  const r = await fetch('/api/report').then(r => r.ok ? r.json() : Promise.reject()).catch(() => ({ lines: ['Tracker: Does Not Answer'] }));
  return [...r.lines, ...[...troubles].slice(-3).map(([t, n]) => `Error on the Page: ${t}${n > 1 ? ` (${n} Times)` : ''}`)];
}

const REASONS = ['Suggestion', 'Bug', 'Other'], TOPICS = ['Map', 'Tracking', 'Items', 'Shops', 'Enemies', 'Hints', 'Licenses', 'Progress', 'Stream Overlay', 'Other'];
const FORM = /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)/; // about.json: "form", with {info} where the Quick Info belongs
const waysTo = about => [
  about.page && ['GitHub', 'Needs a GitHub Account but you\u2019re able to add screenshots to the bug report.', `https://github.com/${about.page}/issues/new?template=report.yml&title={title}&info={info}`],
  FORM.test(about.form || '') && ['Google Form', 'No Account needed. Anonymously send a suggestion or bug report.', about.form],
  ...(about.links || []).filter(l => l.on === 'Discord').map(l => ['Discord', 'Join my Discord server and either add me or report it in the #square-enix text channel.', l.url]),
].filter(Boolean);
const chosen = { reason: '', topic: '' }; // stay chosen while the app is open
const title = () => [chosen.reason, chosen.topic].filter(Boolean).map(x => x + ': ').join('');
const filled = (url, info) => url.replace('{title}', encodeURIComponent(title())).replace('{info}', encodeURIComponent(info));
const choice = (name, key, all) => `<h4>${name}</h4>
    <div class="types topics" role="group" aria-label="${name}">${all.map(t => `<button type="button" data-${key}="${t}" aria-pressed="false">${t}</button>`).join('')}</div>`;

export const reportPage = about => `<h3>Report</h3>
    ${choice('Reason', 'reason', REASONS)}
    ${choice('Topic', 'topic', TOPICS)}
    <h4>Send a Report On:</h4>
    <ul class="ways">${waysTo(about).map(([n, t, url]) => `<li><a class="btn" data-way="${esc(url)}" href="${esc(filled(url, ''))}" target="_blank" rel="noopener">${n}</a><span>${esc(t)}</span></li>`).join('')}</ul>
    <h4>Quick Info for Copy Paste</h4>
    <p>${FORM.test(about.form || '') ? 'GitHub and the Google Form already have it filled in' : 'GitHub already has it filled in'}. For Discord, copy it into your message.</p>
    <p id="sameseed" hidden>The Seed Number alone is not enough to play the exact same game, the Settings count too. If the bug only happens in your Seed, open the Randomizer, go to \u201cHistory\u201d, click on \u201cShare String\u201d at your Seed and paste it into your report as well.</p>
    <textarea id="facts" rows="4" readonly aria-label="Quick Info for Copy Paste"></textarea>
    <p><button type="button" class="btn" id="copyfacts">Copy</button></p>`;

export async function useReport(part) {
  const box = part.querySelector('#facts'), copy = part.querySelector('#copyfacts'), more = part.querySelector('#sameseed');
  const info = await lines();
  const say = () => {
    const l = [...Object.entries(chosen).filter(([, v]) => v).map(([k, v]) => `${k[0].toUpperCase() + k.slice(1)}: ${v}`), ...(chosen.reason === 'Suggestion' ? info.slice(0, 1) : info)]; // a suggestion has nothing to do with the seed or with what went wrong
    box.value = l.join('\n'); box.rows = Math.min(10, l.length); copy.textContent = 'Copy';
    more.hidden = chosen.reason !== 'Bug' || !(info.some(x => x.startsWith('Game: Open World Randomizer')) && info.some(x => x.startsWith('Seed: ')));
    for (const k in chosen) part.querySelectorAll(`[data-${k}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset[k] === chosen[k]));
    part.querySelectorAll('[data-way]').forEach(a => { a.href = filled(a.dataset.way, box.value); });
  };
  for (const k in chosen) part.querySelectorAll(`[data-${k}]`).forEach(b => { b.onclick = () => { chosen[k] = chosen[k] === b.dataset[k] ? '' : b.dataset[k]; say(); }; });
  copy.onclick = async () => { try { await navigator.clipboard.writeText(box.value); } catch { box.select(); document.execCommand('copy'); } copy.textContent = 'Copied'; };
  say();
}

/** what is new, version by version, the newest first. app/about.json: "notes", sorted by topic */
export const notesPage = about => (about.notes || []).map(n => `<h3>Version ${esc(n.version)}</h3><ul class="notes">${Object.entries(n.new).map(([t, l]) => `<li><b>${esc(t)}</b><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul></li>`).join('')}</ul>`).join('') || '<p>Nothing here yet.</p>';
