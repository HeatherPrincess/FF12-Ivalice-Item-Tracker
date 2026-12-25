// Two pages of the options where things are put in order: what the info bar says, and what stands where on a stream.
// Nothing counts before it is saved, but a sample line and a small picture of the stream show it at once.
import { setting, looking, esc } from './store.js';
import { PARTS, PLACES, BOTH, partsInOrder, placeOf, flowsOf, flowOf, waysToShow, timing, pageTime } from './parts.js';
import { ownInfo, piece, piecesInOrder, infoParts, infoHtml, INFO_PLACES, infoFlows, infoFlow } from './info.js';
import { tick } from './switches.js';
import { hint } from './side.js';

const pick = (more, list, now) => `<select ${more}>${list.map(([v, t]) => `<option value="${v}" ${v === now ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
const arrows = name => `<span class="arrows"><button type="button" data-move="-1" aria-label="Move ${name} Up" title="Up">\u25B2</button><button type="button" data-move="1" aria-label="Move ${name} Down" title="Down">\u25BC</button></span>`;
export const halves = (a, b) => `<div class="halves"><div>${a}</div><div>${b}</div></div>`;

export function infoPage() {
  const at = setting('infoPlace', 'bottom');
  return `<div class="sample"><span>How It Looks</span><div class="info"></div></div>${halves(`<h3>Your Own Words</h3><input name="info" type="text" maxlength="200" aria-label="Your Own Words for the Info Bar" placeholder="Difficulty: Hopeless | Shops: random" value="${esc(ownInfo())}" ${looking() ? 'disabled' : ''} spellcheck="false">
    <p>Write anything about this run that people should see, for example the difficulty and what you changed in the Randomizer. Put a | between two things. What stands before a colon is shown smaller. It counts for this playthrough only.</p>
    <h3>In the App</h3><div class="look"><label><span>Where It Stands</span>${pick('name="infoPlace"', INFO_PLACES, at)}</label><label><span>Direction</span>${pick('name="infoFlow"', infoFlows('top'), infoFlow(at))}</label></div>
    <h3>On Your Stream</h3><p>The same line can stand on your stream, for example in a thin bar at the bottom. Its place and its direction there are chosen under Stream Overlay.</p><p><button type="button" class="btn" data-page="stream">Go to Stream Overlay</button></p>`,
  `<h3>What It Shows</h3><p>Tick what you want to see. The arrows change the order.</p><ul class="order pieces">${piecesInOrder().map(([k, name, on, fits]) => `<li data-piece="${k}">${arrows(name)}<label><input type="checkbox" ${on ? 'checked' : ''}>${name}</label><span class="now">${k === 'own' ? '' : fits ? esc(piece(k)[0]?.[1] || 'Nothing Yet') : 'Only with a Randomizer'}</span></li>`).join('')}</ul>`)}`;
}

const GOODS = 'While having this Overlay set to \u201cShow while in a Shop, Hide After\u201d, it will only appear when talking to a Merchant, and it will appear even for a Merchant you have Discovered before.\n\nIf this Overlay is placed on top of another Overlay, that Overlay will be temporarily hidden to show the \u201cLatest Seen in Shops\u201d one instead.\n\nThe \u201cLatest Seen in Shops\u201d Overlay will only disappear after the amount of seconds you set it to, and will then show the previously hidden Overlays again.\n\nIf there is a large amount of Items, the \u201cLatest Seen in Shops\u201d Overlay will cycle between the pages. \u201cSwap Pages Every\u201d sets how many seconds each page stays.';
export function streamPage() {
  const rows = partsInOrder(), names = [...PLACES.map(p => [p[0], p[1]]), ['', 'Not Shown']];
  const row = ([k, name, on]) => `<li data-piece="${k}">${arrows(name)}<b>${name}${k === 'seen' ? hint(GOODS) : ''}</b>${pick(`data-where="${placeOf(k)}" aria-label="Where ${name} Goes"`, names, on ? placeOf(k) : '')}<span class="when">${pick(`data-when aria-label="When ${name} Is Shown"`, waysToShow(k), timing(k)[0])}<span><input type="number" min="1" max="3600" value="${timing(k)[1]}" aria-label="Seconds"> seconds</span></span>${k === 'seen' ? `<label class="pages"><span>Swap Pages Every</span><span><input type="number" min="1" max="3600" name="overlayPage" value="${pageTime()}"> seconds</span></label>` : ''}</li>`;
  const group = ([place, name]) => `<section data-place="${place}"><header><h3>${name}</h3>${place ? `<label><span>Direction</span>${pick(`data-flow="${place}"`, flowsOf(place), flowOf(place))}</label>` : ''}<p class="dim"></p><p class="full" role="status"></p></header><ul class="order">${rows.filter(r => (r[2] ? placeOf(r[0]) : '') === place).map(row).join('')}</ul></section>`;
  return `<div class="stage"><figure><div class="screen"></div><div class="scenes" role="group" aria-label="What the Picture Shows"><button type="button" data-scene="" aria-pressed="true">While Playing</button><button type="button" data-scene="shop" aria-pressed="false">In a Shop</button></div><figcaption>The blue boxes are the game\u2019s own texts and menus.</figcaption></figure>
    <div><h3>Address</h3><p>Add this address in OBS as a Browser source, 1920 wide and 1080 high. It only opens on this PC, so it can be seen on stream.</p>
      <p>The overlay works as long as the app is open. You can minimize the app, but do not close it.</p>
    <div class="copy"><input type="text" readonly aria-label="Overlay Address" value="${esc(location.origin)}/overlay"><button type="button" class="btn" id="copy">Copy</button><a class="btn" id="big" href="/overlay?preview" target="_blank">Big Preview</a></div>
    <div class="ticks one">${tick('overlayLine')}${tick('overlayRest')}${tick('overlayPercent')}${tick('overlaySteps')}</div></div></div>
    <h3>What Goes Where</h3><p>Choose where each Overlay goes and when it is shown. When one disappears, the others move up. The arrows change the order.</p>
    <div class="places"><div class="heads"><span>What</span><span>Where</span><span>When</span></div>${names.map(group).join('')}</div>`;
}

let stop = null; // ends what the options were listening to when they were open the last time
// Makes both pages work. draft(): everything that is chosen right now, for the picture of the stream
export function arrange(form, draft) {
  stop?.abort(); stop = new AbortController();
  const places = form.querySelector('.places'), on = { signal: stop.signal };
  if (!places) return null;
  const list = form.querySelector('.pieces'), sample = form.querySelector('.sample .info'), screen = form.querySelector('.screen'), groups = [...places.querySelectorAll('section')], where = l => l.querySelector('[data-where]');
  let frame = null, big = null, mark = '', shop = false;
  const view = on => { shop = on; form.querySelectorAll('[data-scene]').forEach(b => b.setAttribute('aria-pressed', on === !!b.dataset.scene)); };
  const tell = () => { const l = [frame?.contentWindow, big].filter(Boolean); if (l.length) { const overlay = { ...draft(), mark, shop }; for (const w of l) w.postMessage({ overlay }, location.origin); } };
  const shows = () => [...list.children].filter(l => l.querySelector('input').checked).map(l => l.dataset.piece);
  const chosen = () => {
    const l = [...places.querySelectorAll('li')], each = f => Object.fromEntries(l.map(x => [x.dataset.piece, f(x)]));
    return { overlayParts: l.filter(x => where(x).value).map(x => x.dataset.piece), overlayPlaces: each(x => where(x).dataset.where), overlayFlow: Object.fromEntries([...places.querySelectorAll('[data-flow]')].map(s => [s.dataset.flow, s.value])),
      overlayWhen: each(x => [x.querySelector('[data-when]').value, Math.min(3600, Math.max(1, Math.round(+x.querySelector('.when input').value) || 15))]), overlayPage: Math.min(3600, Math.max(1, Math.round(+form.overlayPage.value) || 8)), infoShows: shows(), infoPlace: form.infoPlace.value, infoFlow: form.infoFlow.value, overlaySolo: false };
  };
  const sync = () => {
    const both = ['left', 'right'].every(s => places.querySelector(`[data-place=column-${s}] li`));
    for (const g of groups) {
      const l = g.querySelectorAll('li'), k = g.dataset.place;
      g.hidden = !l.length;
      g.querySelector('p').textContent = both && k.startsWith('column') ? BOTH : PLACES.find(p => p[0] === k)?.[2] || '';
      l.forEach(x => { const w = x.querySelector('[data-when]'); x.classList.toggle('off', !k); w.nextElementSibling.hidden = w.value === 'always'; });
    }
    const at = form.infoPlace.value, middle = form.infoFlow.querySelector('[value=middle]');
    middle.hidden = middle.disabled = at !== 'top'; form.infoFlow.disabled = at === 'off';
    sample.innerHTML = infoHtml(infoParts(shows(), form.info.value.trim())) || '<em>Nothing Yet</em>'; sample.dataset.flow = form.infoFlow.value;
    tell();
  };
  form.addEventListener('input', e => {
    const s = e.target, li = s.closest('li');
    if (s.dataset.where != null) {
      if (s.value) s.dataset.where = s.value; // remembered while the part is not shown
      places.querySelector(`[data-place="${s.value}"] ul`).append(li);
      sync(); li.classList.remove('moved'); li.scrollIntoView({ block: 'nearest' }); li.classList.add('moved'); return s.focus({ preventScroll: true });
    }
    if (li?.dataset.piece === 'seen' && s.dataset.when != null) view(s.value === 'shop');
    if (s === form.infoPlace) form.infoFlow.value = infoFlow(s.value);
    sync();
  }, on);
  form.addEventListener('click', e => {
    const v = e.target.closest('[data-scene]'); if (v) { view(!!v.dataset.scene); return tell(); }
    const b = e.target.closest('[data-move]'); if (!b) return;
    const li = b.closest('li'), up = b.dataset.move === '-1', other = up ? li.previousElementSibling : li.nextElementSibling;
    if (!other) return;
    up ? other.before(li) : other.after(li);
    b.focus(); if (getComputedStyle(b).visibility === 'hidden') li.querySelector(`[data-move="${up ? 1 : -1}"]`).focus(); // it has arrived at the end
    sync();
  }, on);
  const point = e => { const k = e.type === 'pointerleave' ? '' : e.target.closest('li')?.dataset.piece || ''; if (k !== mark) { mark = k; tell(); } }; // the part lights up in the picture
  for (const t of ['pointerover', 'pointerleave', 'focusin']) places.addEventListener(t, point, on);
  addEventListener('message', e => {
    if (e.origin !== location.origin) return;
    if (e.data === 'overlay ready') tell();
    else if (e.data?.out && e.source === frame?.contentWindow) for (const g of groups) { // what does not fit
      const l = e.data.out[g.dataset.place], names = PARTS.filter(p => l?.includes(p[0])).map(p => p[0] === 'info' ? 'the End of the Info Bar' : p[1]);
      g.querySelector('.full').textContent = !l ? '' : `When everything is there at once, there is not enough room${names.length ? ` for: ${names.join(', ')}` : ''}.`;
    }
  }, on);
  form.querySelector('#big').onclick = e => { const w = window.open('/overlay?preview', 'ivalice-overlay'); if (w) { e.preventDefault(); big = w; } };
  const copy = form.querySelector('#copy'), size = new ResizeObserver(() => screen.style.setProperty('--shrink', screen.clientWidth / 1920));
  copy.onclick = async () => { copy.previousSibling.select(); try { await navigator.clipboard.writeText(copy.previousSibling.value); } catch { document.execCommand('copy'); } copy.textContent = 'Copied'; };
  size.observe(screen);
  sync();
  return { chosen,
    show(k) { if (k !== 'stream' || frame) return; frame = Object.assign(document.createElement('iframe'), { title: 'How Your Stream Overlay Looks', tabIndex: -1, src: '/overlay?preview' }); screen.append(frame); }, // only once it is looked at
    close() { stop.abort(); size.disconnect(); frame?.remove(); frame = null; big?.postMessage({ overlay: {} }, location.origin); } };
}
