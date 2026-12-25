// Keeps a line open to the app for as long as this window exists, also while it is minimized. The app ends when the last window is gone.
let line = null;
function here() {
  if (line) return;
  const l = line = new WebSocket(`ws://${location.host}/api/here`);
  let open = false;
  l.onopen = () => { open = true; };
  l.onclose = () => { if (line === l) line = null; if (!open) fetch('/api/still').catch(() => {}); }; // something on this PC does not allow such lines: ask now and then instead
}
addEventListener('pagehide', () => { if (line?.readyState === 1) line.send('bye'); }); // closed on purpose: no need to wait for it to come back
here();
setInterval(here, 5000);
