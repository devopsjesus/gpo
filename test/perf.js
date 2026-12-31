// Developer tooling: notes how the game runs on this machine, for feedback
// reports to carry, and shows the main figures on screen with ?perf. On the test
// copy, its tag steps through the times of day.
(function () {
  // The tag comes after the scripts in the page. Art is drawn for each time, so
  // another one means loading the page again; the battlefield is kept.
  document.addEventListener('DOMContentLoaded', () => {
    const tag = document.getElementById('testTag');
    if (!tag) return;
    const times = Object.keys(window.Daylight.SUNS), now = window.Daylight.time;
    tag.textContent += ` · ${now}`;
    tag.onclick = () => {
      const address = new URL(location.href);
      address.searchParams.set('time', times[(times.indexOf(now) + 1) % times.length]);
      address.searchParams.set('map', window.game.state.seed);
      location.replace(address);
    };
  });

  const view = window.game.view, frames = [], taps = [], parts = {};
  const keep = (list, value) => {
    list.push(value);
    if (list.length > 600) list.shift(); // the last ten seconds or so
  };
  // The middle, the slow end and the worst of some times, in milliseconds.
  const spread = (list) => {
    if (!list.length) return null;
    const sorted = [...list].sort((a, b) => a - b), at = (q) => +sorted[Math.floor(q * (sorted.length - 1))].toFixed(1);
    return { median: at(0.5), slow: at(0.95), worst: at(1) };
  };

  // Times the parts of each frame, by standing in for them.
  const timed = (owner, name, label) => {
    const real = owner[name], list = parts[label] = [];
    owner[name] = (...args) => {
      const start = performance.now(), result = real(...args);
      keep(list, performance.now() - start);
      return result;
    };
  };
  timed(window.Sim, 'step', 'rules');
  timed(view, 'sync', 'sync');
  timed(view, 'render', 'draw');
  timed(view, 'prepare', 'drawAhead');

  // How long from a finger or button lifting until the screen could show it.
  window.addEventListener('pointerup', (e) => {
    requestAnimationFrame(() => requestAnimationFrame(() => keep(taps, performance.now() - e.timeStamp)));
  }, true);

  const size = () => {
    const game = document.getElementById('game');
    const scale = Math.round((game.getBoundingClientRect().width / game.width) * window.devicePixelRatio);
    return `${game.width}x${game.height} at ${scale}x`;
  };
  const heap = () => performance.memory && Math.round(performance.memory.usedJSHeapSize / 2 ** 20); // only Chrome tells

  let first = null, ready = null, last = 0, since = 0, count = 0, worst = 0;
  const box = new URLSearchParams(location.search).has('perf') && document.createElement('div');
  if (box) {
    box.id = 'perf';
    document.body.append(box);
  }
  function tick(now) {
    if (first === null) first = since = now;
    else {
      keep(frames, now - last);
      count++;
      worst = Math.max(worst, now - last);
    }
    last = now;
    if (ready === null && !view.waiting()) {
      ready = now;
      for (const list of [frames, taps, ...Object.values(parts)]) list.length = 0; // loading is not playing
    }
    if (box && now - since >= 1000) {
      box.textContent = [
        `${Math.round((count * 1000) / (now - since))} fps`, `worst ${Math.round(worst)} ms`, size(),
        `first frame ${(first / 1000).toFixed(1)} s`, heap() && `script heap ${heap()} MB with garbage`,
        `sound ${window.game.sound}`,
      ].filter(Boolean).join(', ');
      since = now;
      count = worst = 0;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  window.Perf = {
    figures() {
      const mean = frames.reduce((sum, ms) => sum + ms, 0) / frames.length;
      return {
        fps: frames.length ? Math.round(1000 / mean) : null,
        frameMs: spread(frames),
        tapToScreenMs: spread(taps),
        partsMs: Object.fromEntries(Object.entries(parts).map(([label, list]) => [label, spread(list)])),
        artLeft: view.waiting(),
        artReadySeconds: ready === null ? null : +(ready / 1000).toFixed(1),
        firstFrameSeconds: first === null ? null : +(first / 1000).toFixed(1),
        picture: size(), pixelRatio: window.devicePixelRatio, heapMB: heap() || null, device: navigator.userAgent,
        sound: window.game.sound,
      };
    },
  };
})();
