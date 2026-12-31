// Counts visits and play on the public site, at GoatCounter: no cookies, nothing
// that says who is playing, and none of their script, only requests for a
// picture. tools/publish.py says where to send in the public copies alone, so
// the game anywhere else sends nothing.
(function () {
  const to = document.querySelector('meta[name="stats"]');
  if (!to || location.hostname !== to.dataset.host) return;
  const mark = to.dataset.prefix || ''; // the test copy's counts are kept apart

  const send = (name, more) => {
    const picture = new Image();
    picture.referrerPolicy = 'no-referrer';
    picture.src = `${to.content}?${new URLSearchParams({
      p: name === '/' ? `/${mark}` : `${mark}${name}`, s: `${screen.width},${screen.height},${window.devicePixelRatio}`,
      rnd: Math.random().toString(36).slice(2), ...more,
    })}`;
  };
  // A name is counted once for each visitor in eight hours, unless `every` asks
  // for each time.
  const count = (name, every) => send(name, { e: 'true', ...(every && { ns: '1' }) });
  // The span a number falls in, such as under-2s, 2-4s or over-15s.
  const span = (value, edges, unit) => {
    const i = edges.findIndex((edge) => value < edge);
    if (i < 0) return `over-${edges[edges.length - 1]}${unit}`;
    return i ? `${edges[i - 1]}-${edges[i]}${unit}` : `under-${edges[0]}${unit}`;
  };

  send('/', { t: document.title, r: document.referrer, q: location.search });
  count(`device/${window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'}`);

  const errors = new Set();
  const failed = (text) => {
    const name = `error/${text}`.slice(0, 150);
    if (errors.size >= 5 || errors.has(name)) return; // one in every frame would flood
    errors.add(name);
    count(name);
  };
  window.addEventListener('error', (e) => {
    // Only the game's own scripts, not whatever else a browser runs on the page.
    if (!e.filename?.startsWith(location.origin)) return;
    failed(`${e.message} at ${e.filename.split('/').pop().split('?')[0]}:${e.lineno}`);
  });
  window.addEventListener('unhandledrejection', (e) => failed(String(e.reason)));

  // How long until the start screen shows. A page left in the background draws
  // nothing until it is looked at, so it is not timed.
  let away = document.visibilityState === 'hidden';
  document.addEventListener('visibilitychange', () => { away = true; });
  document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!away) count(`load/${span(performance.now() / 1000, [2, 4, 8, 15], 's')}`);
  })));

  window.Stats = {
    started: (mission, place) => count(`start/${mission}/${place}`, true),
    ended(mission, won, seconds) {
      count(`end/${mission}/${won ? 'won' : 'lost'}`, true);
      count(`length/${mission}/${span(seconds / 60, [1, 2, 4, 8], 'min')}`, true);
    },
    intro: (how) => count(`intro/${how}`),
    learned: () => count('campaign/tutorial', true),
    // A save word typed in, taken or not; never the word.
    word: (taken) => count(`campaign/load/${taken ? 'used' : 'rejected'}`, true),
    // The Home Screen offer taken up: 'add' where a browser can, 'how' for steps.
    home: (what) => count(`home/${what}`),
  };
})();
