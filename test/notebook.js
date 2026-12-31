// A notebook page written by a boy of about nine, for the campaign's briefings,
// in pixel lettering of our own: whole pixels of the game's palette, enlarged by
// whole numbers, so it stays clear however small. Words bob a little, shouts
// are in red crayon and mistakes are scribbled out.
(function (root) {
  // Each letter's rows from the top: seven above the line, then two for tails.
  const G = {
    a: '.... .... .##. ...# .### #..# .###',
    b: '#... #... ###. #..# #..# #..# ###.',
    c: '.... .... .### #... #... #... .###',
    d: '...# ...# .### #..# #..# #..# .###',
    e: '.... .... .##. #..# #### #... .###',
    f: '..## .#.. ###. .#.. .#.. .#.. .#..',
    g: '.... .... .### #..# #..# #..# .### ...# .##.',
    h: '#... #... ###. #..# #..# #..# #..#',
    i: '# . # # # # #',
    j: '..# ... ..# ..# ..# ..# ..# ..# ##.',
    k: '#... #... #..# #.#. ##.. #.#. #..#',
    l: '#. #. #. #. #. #. .#',
    m: '..... ..... ##.#. #.#.# #.#.# #.#.# #.#.#',
    n: '.... .... ###. #..# #..# #..# #..#',
    o: '.... .... .##. #..# #..# #..# .##.',
    p: '.... .... ###. #..# #..# #..# ###. #... #...',
    q: '.... .... .### #..# #..# #..# .### ...# ...#',
    r: '... ... #.# ##. #.. #.. #..',
    s: '.... .... .### #... .##. ...# ###.',
    t: '.#. .#. ### .#. .#. .#. ..#',
    u: '.... .... #..# #..# #..# #..# .###',
    v: '..... ..... #...# #...# #...# .#.#. ..#..',
    w: '..... ..... #...# #...# #.#.# #.#.# .#.#.',
    x: '.... .... #..# #..# .##. #..# #..#',
    y: '.... .... #..# #..# #..# #..# .### ...# .##.',
    z: '.... .... #### ...# .##. #... ####',
    A: '.##. #..# #..# #### #..# #..# #..#',
    B: '###. #..# #..# ###. #..# #..# ###.',
    C: '.### #... #... #... #... #... .###',
    D: '###. #..# #..# #..# #..# #..# ###.',
    E: '#### #... #... ###. #... #... ####',
    F: '#### #... #... ###. #... #... #...',
    G: '.##. #..# #... #.## #..# #..# .###',
    H: '#..# #..# #..# #### #..# #..# #..#',
    I: '### .#. .#. .#. .#. .#. ###',
    J: '..## ...# ...# ...# ...# #..# .##.',
    K: '#..# #..# #.#. ##.. #.#. #..# #..#',
    L: '#... #... #... #... #... #... ####',
    M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
    N: '#...# ##..# ##..# #.#.# #..## #..## #...#',
    O: '.##. #..# #..# #..# #..# #..# .##.',
    P: '###. #..# #..# ###. #... #... #...',
    Q: '.##.. #..#. #..#. #..#. #..#. #.#.. .#.##',
    R: '###. #..# #..# ###. #.#. #..# #..#',
    S: '.### #... #... .##. ...# ...# ###.',
    T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    U: '#..# #..# #..# #..# #..# #..# ####',
    V: '#...# #...# #...# #...# #...# .#.#. ..#..',
    W: '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
    X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
    Z: '#### ...# ...# ..#. .#.. #... ####',
    0: '.##. #..# #..# #..# #..# #..# .##.',
    1: '.#. ##. .#. .#. .#. .#. ###',
    2: '.##. #..# ...# ..#. .#.. #... ####',
    3: '###. ...# ...# .##. ...# ...# ###.',
    4: '#..# #..# #..# #### ...# ...# ...#',
    5: '#### #... ###. ...# ...# #..# .##.',
    6: '.##. #... #... ###. #..# #..# .##.',
    7: '#### ...# ..#. ..#. .#.. .#.. .#..',
    8: '.##. #..# #..# .##. #..# #..# .##.',
    9: '.##. #..# #..# .### ...# ...# .##.',
    ' ': '...', '.': '. . . . . . #', ',': '.. .. .. .. .. .. .# #.', '!': '# # # # # . #', ':': '. . . # . . #',
    "'": '# #', '"': '#.# #.#', '-': '... ... ... ... ###', '?': '.##. #..# ...# ..#. .#.. .... .#..',
  };
  const PENCIL = 0x2a2830, RED = 0xc42214, GREEN = 0x2e6a22, BROWN = 0x8a4a18;
  const PAPER = 0xe0dcc0, RULE = 0x8ca8b8, MARGIN = 0xb84838, HOLE = 0x1f2416;
  const LEAD = 12, SPACE = 4; // between the ruled lines, and between words, in the page's pixels
  // How many CSS pixels a page pixel may be.
  const SMALLEST = 1.5, BIGGEST = 3;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rows = (ch) => (G[ch] || G['?']).split(' ');
  const rowsOf = (ch) => (ch === ' ' ? ['...'] : rows(ch));
  const widthOf = (text) => [...text].reduce((sum, ch) => sum + rowsOf(ch)[0].length + 1, -1);

  // Where each word of `text` goes, wrapped between `left` and `right` from the
  // line at `base`; returns the words and the last line's place.
  function layOut(text, left, right, base) {
    const words = [];
    let x = left, y = base;
    for (const raw of text.split(' ')) {
      const shout = raw.startsWith('*'), wrong = raw.startsWith('~'), word = raw.replace(/[*~]/g, '');
      const wide = widthOf(word);
      if (x > left && x + wide > right) {
        x = left;
        y += LEAD;
      }
      words.push({ word, x, y, wide, shout, wrong });
      x += wide + SPACE;
    }
    return { words, end: y };
  }

  // `entry` may give another `title`, `body`, `aside` and `doodle: 'kite'`. The
  // page fills `width` by `height` CSS pixels on a screen of `dpr` of its own
  // pixels to each, one page pixel a whole number of them: the biggest at which
  // the writing fits. If even the smallest is too big, the page grows longer.
  function page(canvas, width, height, seed = 9, entry = {}, { dpr = 1 } = {}) {
    const TITLE = entry.title || 'Day 4: Past the Fence';
    const BODY = entry.body || [
      'Mom says we are *NOT* ~alowed~ allowed past the back fence. But she never said anything about army men!',
      'The tan guys draged Dusty into the woods. Go get him!!',
    ];

    // The writing laid out on a page `across` page pixels wide.
    function lay(across) {
      const margin = Math.round(across * 0.08) + 8, left = margin + 4;
      let base = LEAD * 3;
      const body = [];
      for (const text of BODY) {
        const { words, end } = layOut(text, left, across - 4, base);
        body.push(...words);
        base = end + LEAD;
      }
      return { margin, left, body, end: base - LEAD + 3, fits: widthOf(TITLE) <= across - left - 4 };
    }

    const smallest = Math.max(1, Math.ceil(SMALLEST * dpr));
    let block = Math.max(smallest, Math.floor(BIGGEST * dpr)), W, H, laid;
    for (; ; block--) {
      W = Math.floor((width * dpr) / block);
      H = Math.floor((height * dpr) / block);
      laid = lay(W);
      if ((laid.fits && laid.end <= H) || block === smallest) break;
    }
    if (laid.end > H) H = laid.end + 4;

    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${(W * block) / dpr}px`;
    canvas.style.height = `${(H * block) / dpr}px`;
    canvas.style.imageRendering = 'pixelated';
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(W, H);
    const pixels = new Uint32Array(img.data.buffer);
    // The game's palette, or the lettering's copy of it in the study pages.
    const snap = root.Pixels ? (hex) => root.Pixels.palette[root.Pixels.ink(hex)] : root.Lettering.snap;
    const colour = (hex) => {
      const [r, g, b] = snap(hex);
      return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
    };
    const rnd = rng(seed);
    const set = (x, y, word) => {
      x = Math.round(x);
      y = Math.round(y);
      if (x >= 0 && y >= 0 && x < W && y < H) pixels[y * W + x] = word;
    };

    // Straight lines a pixel wide between the points.
    function line(points, hex) {
      const word = colour(hex);
      for (let i = 0; i + 1 < points.length; i++) {
        const [[x0, y0], [x1, y1]] = [points[i], points[i + 1]];
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
        for (let s = 0; s <= steps; s++) set(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, word);
      }
    }

    // A word with its line at `y`.
    function write(text, x, y, hex) {
      const word = colour(hex);
      for (const ch of text) {
        const shape = rowsOf(ch);
        shape.forEach((row, j) => {
          for (let i = 0; i < row.length; i++) if (row[i] === '#') set(x + i, y - 6 + j, word);
        });
        x += shape[0].length + 1;
      }
    }

    // Words where they were laid, some a pixel high, shouted ones in red and
    // underlined, and wrong ones scribbled out.
    function writeWords(words) {
      for (const { word, x, y, wide, shout, wrong } of words) {
        write(word, x, y - (rnd() < 0.2 ? 1 : 0), shout ? RED : PENCIL);
        if (shout) line([[x, y + 3], [x + wide, y + 3]], RED);
        if (wrong) {
          const zig = [];
          for (let k = 0; k <= wide; k += 3) zig.push([x + k, y - (k % 2 ? 1 : 5)]);
          line(zig, PENCIL);
          line([[x - 1, y - 2], [x + wide, y - 4]], PENCIL);
        }
      }
    }

    // A kite snapped in two, its string trailing.
    function brokenKite(x, y, u) {
      const draw = (points, hex) => line(points.map(([a, b]) => [x + a * u, y + b * u]), hex);
      draw([[7, -13], [0, -7], [6, -5], [8, -8], [10, -5], [15, -7], [7, -13]], RED);
      draw([[7, -12], [8, -8]], BROWN);
      draw([[6, -3], [9, 2], [13, -3], [11, -2], [9, -4], [6, -3]], RED);
      draw([[9, 1], [10, -2]], BROWN);
      draw([[9, 2], [13, 0], [16, 2], [20, 0], [23, 1]], PENCIL);
    }

    // Stick men and a fence, as a boy draws them.
    function doodle(x, y, u) {
      const draw = (points, hex) => line(points.map(([a, b]) => [x + a * u, y + b * u]), hex);
      const man = (ox, hex, way) => {
        draw([[ox, -7], [ox - 1.5, -5.5], [ox + 1.5, -5.5], [ox, -7]], hex);
        draw([[ox, -5.5], [ox, -2]], hex);
        draw([[ox - 1.5, 1.5], [ox, -2], [ox + 1.5, 1.5]], hex);
        draw([[ox - way, -3.5], [ox + way * 4, -4]], hex);
      };
      man(0, GREEN, 1);
      for (let k = 0; k < 4; k++) draw([[9 + k * 2, 1.5], [9 + k * 2, -5], [10 + k * 2, -6], [10 + k * 2, -5]], BROWN);
      draw([[8, -1.5], [17, -2]], BROWN);
      man(23, BROWN, -1);
      draw([[3, -8], [8, -11], [16, -11], [20, -9]], RED);
      draw([[18, -9], [20, -9], [20, -11]], RED);
    }

    // The page: ruled lines, the red margin and ring holes.
    pixels.fill(colour(PAPER));
    const rule = colour(RULE), margin = colour(MARGIN), hole = colour(HOLE);
    for (let y = LEAD + 1; y < H; y += LEAD) pixels.fill(rule, y * W, (y + 1) * W);
    for (let y = 0; y < H; y++) set(laid.margin, y, margin);
    for (let y = 8; y < H; y += LEAD * 2) {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5) set(5 + dx, y + dy, hole);
    }

    write(TITLE, laid.left, LEAD, PENCIL);
    line([[laid.left - 1, LEAD + 4], [laid.left + widthOf(TITLE), LEAD + 4]], PENCIL);
    writeWords(laid.body);

    // What is left of the page gets drawn on, standing on the lowest line.
    const foot = Math.floor((H - 4) / LEAD) * LEAD;
    const u = Math.min(1.5, (foot - laid.end) / 14.5);
    if (u >= 0.9) {
      (entry.doodle === 'kite' ? brokenKite : doodle)(laid.left + 2, foot - u * 2, u);
      const aside = layOut(entry.aside || '*dont* *tell!!*', Math.round(laid.left + u * 28), W - 2, foot);
      if (aside.end === foot) writeWords(aside.words);
    }
    ctx.putImageData(img, 0, 0);
  }

  root.Notebook = { page };
})(window);
