// Level 0 on the screen: the strip along the top of the battlefield with the
// nudge and Skip, and a flashing arrow at what to tap once the player has waited
// a while. The nudges themselves are in tutorial.js; main.js says what to show.
(function () {
  // The arrow, pointing down: x is the outline, o the fill.
  const ARROW = [
    '...xxxxx...', '...xooox...', '...xooox...', '...xooox...', '...xooox...', 'xxxxooooxxx',
    'xoooooooooox', '.xoooooooox.', '..xoooooox..', '...xooooox..', '....xooox...', '.....xox....', '......x.....',
  ];
  const SCALE = 3;

  window.Lesson = ({ view, skip }) => {
    const strip = document.createElement('div');
    strip.id = 'lesson';
    strip.hidden = true;
    const words = document.createElement('span'), button = document.createElement('button');
    words.setAttribute('aria-live', 'polite');
    button.textContent = 'Skip';
    button.onclick = skip;
    strip.append(words, button);
    document.getElementById('banners').prepend(strip);

    const arrow = document.createElement('canvas');
    arrow.id = 'pointer';
    arrow.hidden = true;
    const width = Math.max(...ARROW.map((row) => row.length));
    arrow.width = width;
    arrow.height = ARROW.length;
    const ctx = arrow.getContext('2d');
    ARROW.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      ctx.fillStyle = window.View.css(c === 'x' ? 0x0a0805 : 0xf4d040);
      ctx.fillRect(x, y, 1, 1);
    }));
    arrow.style.width = `${width * SCALE}px`;
    arrow.style.height = `${ARROW.length * SCALE}px`;
    document.body.append(arrow);

    // Where on the screen a target is: the middle of a button, or a man's head.
    function place(target) {
      if (target.el) {
        const el = document.querySelector(target.el), r = el?.getBoundingClientRect();
        return r?.width ? { x: r.left + r.width / 2, y: r.top + 4, below: r.bottom - 4 } : null;
      }
      const at = view.screenOf(target.x, target.z), field = document.getElementById('game').getBoundingClientRect();
      // Off screen, it waits at the edge nearest it.
      const x = Math.max(field.left + 24, Math.min(field.right - 24, at.x));
      const y = Math.max(field.top + 60, Math.min(field.bottom - 8, at.y - 30));
      return { x, y, below: y + 34 };
    }

    return {
      // `skippable` shows Skip; with no text the strip is away.
      say(text, skippable = true) {
        if (words.textContent !== text) words.textContent = text;
        button.hidden = !skippable;
        strip.hidden = !text;
      },
      // Flashes an arrow at `target` (tutorial.js), or puts it away.
      point(target) {
        const at = target && place(target);
        arrow.hidden = !at || Math.floor(performance.now() / 400) % 4 === 3;
        if (arrow.hidden) return;
        const tall = ARROW.length * SCALE, up = at.y - tall < 0; // no room above: point up from below
        arrow.style.transform = up ? 'scaleY(-1)' : '';
        arrow.style.left = `${Math.round(at.x - (width * SCALE) / 2)}px`;
        arrow.style.top = `${Math.round(up ? at.below : at.y - tall)}px`;
      },
    };
  };
})();
