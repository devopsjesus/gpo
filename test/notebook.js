// A notebook page written by a boy of about nine, for the campaign's briefings.
// Every letter is drawn afresh from strokes, so that no two come out alike, the
// lines wander, and mistakes are scribbled out. Drawn in the game's palette.
(function (root) {
  // Strokes on a grid: capitals reach 0, small letters 3, the line is 8 and
  // tails reach 11. A stroke beginning ~ is drawn as a curve.
  const G = {
    a: [4, '~3.6,3.8 2,3 0.4,4.4 0.4,6.8 1.8,8 3.4,6.8;3.6,3.2 3.5,6.8 4.2,8'],
    b: [3.8, '0.4,0 0.5,8;~0.5,5 2.2,3.2 3.8,4.8 3.2,7.6 1.6,8 0.5,7'],
    c: [3.5, '~3.4,3.8 2,3 0.4,4.6 0.5,7 1.9,8 3.5,7.2'],
    d: [4, '~3.4,4.2 2,3.2 0.4,4.8 0.5,7.2 1.9,8 3.4,6.6;3.6,0 3.6,7 4.2,8'],
    e: [3.6, '~0.5,5.6 3.4,5.4 3,3.4 1.6,3 0.4,4.6 0.5,7 2,8 3.6,7'],
    f: [2.8, '~3,0.6 1.8,0 1.2,1.6 1.2,8;0,3.6 2.8,3.4'],
    g: [3.8, '~3.4,3.8 1.8,3 0.4,4.6 0.6,6.8 2,7.6 3.4,6.4;~3.6,3.2 3.6,9.6 2.4,11 0.6,10.2'],
    h: [3.6, '0.4,0 0.5,8;~0.5,5.4 1.8,3.2 3.4,3.8 3.6,8'],
    i: [1.4, '0.7,3.2 0.8,8;0.7,1.2 0.9,1.6'],
    j: [2, '~1.6,3.2 1.6,9.6 0.8,11 0,10.2;1.5,1.2 1.7,1.6'],
    k: [3.4, '0.4,0 0.5,8;3.2,3.2 0.6,5.8 3.4,8'],
    l: [1.4, '~0.5,0 0.6,7 1.4,8'],
    m: [5.6, '0.4,3.2 0.5,8;~0.5,5 1.6,3.2 2.8,3.8 2.9,8;~2.9,5 4,3.2 5.3,3.9 5.4,8'],
    n: [3.6, '0.4,3.2 0.5,8;~0.5,5 1.8,3.2 3.2,3.8 3.4,8'],
    o: [3.8, '~2,3 0.4,4.4 0.5,6.9 1.9,8 3.4,6.8 3.5,4.4 2.1,3 1.4,3.3'],
    p: [3.8, '0.4,3.2 0.4,11;~0.5,4.6 2,3 3.7,4.2 3.4,7 2,7.8 0.6,7'],
    q: [3.8, '~3.3,3.8 1.8,3 0.4,4.8 0.6,7 2,7.8 3.3,6.4;3.5,3.2 3.5,11 4.4,10'],
    r: [2.8, '0.4,3.2 0.5,8;~0.5,5 1.6,3.2 3,3.4'],
    s: [3.2, '~3.1,3.6 1.6,3 0.5,4 1,5.2 2.6,5.8 3,7 1.8,8 0.3,7.4'],
    t: [3, '1.3,1 1.4,7.2 2.2,8 3,7.4;0,3.4 3,3.2'],
    u: [3.6, '~0.4,3.2 0.4,6.6 1.6,8 3.2,6.6;3.3,3.2 3.4,7 4,8'],
    v: [3.4, '0.2,3.2 1.7,8 3.4,3.2'],
    w: [5.2, '0.2,3.2 1.3,8 2.6,4.4 3.9,8 5.2,3.2'],
    x: [3.2, '0.2,3.2 3.2,8;3.2,3.2 0.2,8'],
    y: [3.4, '~0.3,3.2 0.6,6.2 1.8,7.4 3.1,6.2;~3.3,3.2 3.2,9.6 2,11 0.5,10.4'],
    z: [3.2, '0.3,3.3 3.2,3.2 0.3,8 3.4,7.8'],
    A: [5, '0,8 2.5,0 5,8;1.1,5.2 3.9,5.1'],
    B: [4, '0.4,0 0.4,8;~0.4,0.2 3,0.4 3.4,2.4 0.6,4;~0.6,4 3.8,4.4 4,7 0.4,8'],
    C: [4.6, '~4.6,1.4 2.8,0 0.6,1.8 0.4,5.8 2.4,8 4.6,6.8'],
    D: [4.6, '0.4,0 0.5,8;~0.3,0.1 3,0.6 4.6,3.4 4,6.8 0.3,8'],
    E: [3.8, '3.8,0.1 0.4,0 0.5,8 3.9,7.8;0.5,4 3,3.8'],
    F: [3.8, '3.9,0 0.4,0.1 0.5,8;0.5,4 3,3.8'],
    G: [4.8, '~4.6,1.2 2.6,0 0.4,2 0.4,6 2.4,8 4.6,6.8 4.6,4.6;2.8,4.6 4.8,4.5'],
    H: [4.4, '0.4,0 0.5,8;4.2,0 4.3,8;0.5,4.1 4.3,3.9'],
    I: [2.6, '1.3,0 1.4,8;0,0.1 2.6,0;0,8 2.7,7.9'],
    M: [6, '0.2,8 0.8,0 3,4.6 5.2,0 5.8,8'],
    N: [4.6, '0.4,8 0.5,0 4.2,8 4.4,0'],
    O: [5, '~2.6,0 0.5,1.8 0.4,5.8 2.3,8 4.4,6.2 4.7,2.2 2.9,0 1.9,0.4'],
    P: [4, '0.4,0 0.5,8;~0.3,0.2 3.6,0.4 3.9,2.8 0.5,4.4'],
    S: [4.2, '~4,1.2 2.2,0 0.5,1.6 1.2,3.4 3.2,4.4 4.2,6.2 2.4,8 0.2,7'],
    T: [4.6, '0,0.2 4.6,0;2.3,0.1 2.4,8'],
    W: [6.6, '0,0 1.6,8 3.3,2.4 5,8 6.6,0'],
    '0': [3.8, '~1.9,0 0.3,2.4 0.4,6 1.9,8 3.4,6 3.5,2.2 1.9,0'],
    1: [2.4, '0.3,1.8 1.8,0 1.8,8'], 2: [3.8, '~0.4,1.8 1.8,0 3.5,1.4 2.8,3.8 0.2,8 3.8,7.8'],
    3: [3.6, '~0.3,0.8 2,0 3.4,1.6 1.4,3.8 3.4,5 3.2,7.2 1.6,8 0.2,7.2'],
    4: [4.2, '2.8,0 0.2,5.6 4.2,5.4;3.1,2.6 3.1,8'],
    '.': [1, '0.4,7.6 0.8,7.9'], ',': [1.2, '0.8,7.4 0.2,9.2'], '!': [1.2, '0.7,0 0.6,5.6;0.5,7.6 0.8,7.9'],
    ':': [1, '0.4,4 0.8,4.2;0.4,7.4 0.8,7.7'], "'": [1, '0.7,0.4 0.3,2.2'], '?': [3.4, '~0.3,1.6 1.8,0 3.2,1.4 1.7,3.6 1.6,5.4;1.5,7.6 1.9,7.9'],
  };
  G.J = G.j; G.K = [4, '0.4,0 0.5,8;4,0 0.6,4.6 4.2,8']; G.L = [3.6, '0.4,0 0.5,8 3.8,7.8']; G.R = [4.2, G.P[1] + ';1.4,4.3 4.2,8'];
  G.U = [4.4, '~0.4,0 0.4,6 2.2,8 4,6 4.2,0']; G.V = [4.6, '0,0 2.3,8 4.6,0']; G.Y = [4.4, '0,0 2.2,3.8 4.4,0;2.2,3.8 2.3,8'];

  const PENCIL = [0x34303a, 0x3e3a42, 0x2a2830], RED = [0xb01810, 0xc42214], GREEN = [0x2e6a22, 0x386f28], BROWN = [0x8a4a18, 0x9a5a20];
  const PAPER = 0xe0dcc0, RULE = 0x8ca8b8, MARGIN = 0xb84838;
  // About how many CSS pixels a page pixel is, and the smallest the writing gets,
  // in CSS pixels to a unit of the grid: any smaller and the letters collide.
  const PIXEL = 0.67, LEAST = 2.2;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The game's palette, or the lettering's copy of it in the study pages.
  const palette = () => (root.Pixels ? (hex) => root.Pixels.palette[root.Pixels.ink(hex)] : root.Lettering.snap);

  // Pencil and crayon on `sheet`, of `img` and its `width` by `rows`, with `s`
  // page pixels to a CSS pixel.
  function crayon(sheet, s, snap, rnd) {
    const set = (x, y, hex) => {
      x = Math.round(x);
      y = Math.round(y);
      if (x >= 0 && y >= 0 && x < sheet.width && y < sheet.rows) sheet.img.data.set([...snap(hex), 255], (y * sheet.width + x) * 4);
    };

    // A stroke of pencil or crayon: points smoothed and shaken a little.
    function stroke(points, inks, r, curved) {
      const at = (i) => points[Math.max(0, Math.min(points.length - 1, i))];
      const phase = rnd() * 6, ink = inks[Math.floor(rnd() * inks.length)];
      let travelled = 0;
      for (let i = 0; i < points.length - 1; i++) {
        const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
        const steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 2));
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          const spline = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
          travelled += 0.5;
          const shake = Math.sin(travelled * 0.34 / s + phase) * r * 0.45;
          const x = (curved ? spline(0) : p1[0] + (p2[0] - p1[0]) * t) + shake * 0.6;
          const y = (curved ? spline(1) : p1[1] + (p2[1] - p1[1]) * t) + shake * 0.4;
          // Pressing harder at the start of a stroke than at its end.
          const size = r * (1.12 - 0.3 * ((i + t) / (points.length - 1)));
          for (let dy = -Math.ceil(size); dy <= size; dy++) {
            for (let dx = -Math.ceil(size); dx <= size; dx++) {
              if (dx * dx + dy * dy <= size * size) set(x + dx, y + dy, ink);
            }
          }
        }
      }
    }

    // Colours in between the outlines `polys`, leaving every `gap`th slanting
    // line bare, as a crayon does.
    function fill(polys, hex, gap) {
      const inside = (x, y) => {
        let hit = false;
        for (const p of polys) {
          for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
            if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit;
          }
        }
        return hit;
      };
      const xs = polys.flat().map((p) => p[0]), ys = polys.flat().map((p) => p[1]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
        for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
          if (inside(x + 0.5, y + 0.5) && !(gap && (x + y) % gap === 0)) set(x, y, hex);
        }
      }
    }
    return { set, stroke, fill };
  }

  // A 1990s "SOON!": the cool S that every child drew, tall and thin, then block
  // letters, all coloured in red. Each letter is its width, outlines and inner lines.
  const COOL = (points) => points.map(([a, b]) => [a * 1.3, b * 1.2 - 1]);
  const RING = [[[1.5, 0], [4.5, 0], [6, 2], [6, 8], [4.5, 10], [1.5, 10], [0, 8], [0, 2]], [[2, 3], [4, 3], [4, 7], [2, 7]]];
  const STAMP = [
    // Its two ends are cut flat, level with the middle of each row of strokes.
    [5.2, [COOL([[2, 0], [4, 2], [4, 4], [2, 4], [4, 6], [4, 8], [2, 10], [0, 8], [0, 6], [2, 6], [0, 4], [0, 2]])],
      [[[2, 2], [2, 4]], [[2, 6], [2, 8]]].map(COOL)],
    [6, RING], [6, RING],
    [6, [[[0, 0], [2, 0], [4, 5], [4, 0], [6, 0], [6, 10], [4, 10], [2, 5], [2, 10], [0, 10]]]],
    [2.2, [[[0, 0], [2.2, 0], [1.7, 6.5], [0.5, 6.5]], [[0.2, 7.8], [2, 7.8], [2, 10], [0.2, 10]]]],
  ];
  const DARK = [0x701008];
  const WIDE = 29.8, TALL = 12; // of the whole word, in units

  // Draws it from (`x`, `y`), `k` pixels to a unit.
  function soon({ stroke, fill }, x, y, k, gap) {
    const r = Math.max(0.8, k * 0.25);
    for (const [wide, shapes, inner = []] of STAMP) {
      const move = (points) => points.map(([a, b]) => [x + a * k, y + (b + 1) * k]);
      const outlines = shapes.map(move);
      fill(outlines, RED[0], gap);
      for (const p of outlines) stroke([...p, p[0]], DARK, r, false);
      for (const p of inner) stroke(move(p), DARK, r, false);
      x += (wide + 1.1) * k;
    }
  }

  // SOON! alone, on a clear `canvas` `tall` CSS pixels high.
  function sticker(canvas, tall, { dpr = 1 } = {}) {
    const block = Math.max(1, Math.round(dpr * PIXEL)), s = dpr / block;
    const k = (tall * s) / (TALL + 1); // with room for the outline
    const sheet = { width: Math.ceil((WIDE + 1) * k), rows: Math.ceil((TALL + 1) * k) };
    canvas.width = sheet.width;
    canvas.height = sheet.rows;
    const ctx = canvas.getContext('2d');
    sheet.img = ctx.createImageData(sheet.width, sheet.rows);
    soon(crayon(sheet, s, palette(), rng(1)), k / 2, k / 2, k);
    ctx.putImageData(sheet.img, 0, 0);
    canvas.style.width = `${(sheet.width * block) / dpr}px`;
    canvas.style.height = `${(sheet.rows * block) / dpr}px`;
    canvas.style.imageRendering = 'pixelated';
  }

  // `entry` may give another `title`, `body`, `aside` and `doodle: 'kite'` (the
  // broken kite, and whose fault it was), and end the body with a big `soon`. The
  // page is `width` by `height` CSS pixels on a screen of `dpr` of its own to
  // each, and a page pixel a whole number of those. The writing shrinks to fit,
  // but not past what can be read: then the page grows longer.
  function page(canvas, width, height, seed = 9, entry = {}, { dpr = 1 } = {}) {
    const block = Math.max(1, Math.round(dpr * PIXEL)), s = dpr / block; // page pixels to a CSS pixel
    width = Math.floor(width * s);
    height = Math.floor(height * s);
    const rnd = rng(seed);
    const sheet = { img: null, width, rows: 0 };
    const { set, stroke, fill } = crayon(sheet, s, palette(), rnd);

    function glyph(ch, x, base, u, inks, big = 1) {
      const [w, strokes] = G[ch] || G['?'];
      const sx = u * big * (0.86 + rnd() * 0.3), sy = u * big * (0.84 + rnd() * 0.34), tilt = (rnd() - 0.45) * 0.24;
      const lift = (rnd() - 0.5) * u * 0.4;
      for (const part of strokes.split(';')) {
        const curved = part.startsWith('~');
        const points = part.replace('~', '').split(' ').map((p) => {
          const [gx, gy] = p.split(',').map(Number);
          const jx = gx + (rnd() - 0.5) * 0.65, jy = gy - 8 + (rnd() - 0.5) * 0.65;
          const px = jx * sx - jy * sy * tilt, py = jy * sy + jx * sx * tilt * 0.5;
          return [x + px, base + lift + py];
        });
        stroke(points, inks, Math.max(0.7, u * big * 0.42), curved);
      }
      return w * sx;
    }

    const widthOf = (word, u, big = 1) => [...word].reduce((sum, ch) => sum + ((G[ch] || G['?'])[0] + 1.25) * u * big, 0);

    // Lays out words, *shouted* ones in red crayon and ~wrong~ ones scribbled out.
    function write(text, left, right, base, u, lead, draw) {
      let x = left, y = base, slope = (rnd() - 0.5) * 0.008;
      for (const raw of text.split(' ')) {
        const shout = raw.startsWith('*'), wrong = raw.startsWith('~');
        const word = raw.replace(/[*~]/g, '');
        const big = shout ? 1.3 : 1;
        const need = widthOf(word, u, big);
        if (x + need > right) {
          x = left + (rnd() - 0.3) * u * 3;
          y += lead;
          slope = (rnd() - 0.5) * 0.008;
        }
        const startX = x, wordLift = (rnd() - 0.5) * u * 0.5;
        const drift = () => y + wordLift + (x - left) * slope;
        if (draw) {
          for (const ch of word) x += glyph(ch, x, drift(), u, shout ? RED : PENCIL, big) + u * (0.8 + rnd() * 0.9);
          if (shout) for (const under of [1.8, 3.4]) stroke([[startX, drift() + under * u], [x - u, drift() + (under - 0.6) * u]], RED, u * 0.4, false);
          if (wrong) {
            const points = [];
            for (let k = 0; k <= 14; k++) points.push([startX + ((x - startX) * k) / 14, drift() - (k % 2 ? 1 : 5.5) * u + (rnd() - 0.5) * u]);
            stroke(points, PENCIL, u * 0.4, false);
            stroke([[startX - u, drift() - 2.5 * u], [x, drift() - 3.4 * u]], PENCIL, u * 0.45, false);
          }
        } else x += need;
        x += u * (2.6 + rnd() * 2);
      }
      return y;
    }

    // A kite snapped in two, its string trailing.
    function brokenKite(x, y, u) {
      const line = (points, inks, curved) => stroke(points.map(([a, b]) => [x + a * u, y + b * u]), inks, u * 0.45, curved);
      line([[7, -13], [0, -7], [6, -5], [8, -8], [10, -5], [15, -7], [7, -13]], RED);
      line([[7, -12], [7.8, -8.2]], BROWN);
      line([[6, -3], [9, 1.6], [13, -2.8], [11, -2], [9, -4], [6, -3]], RED);
      line([[9, 1], [9.6, -2.4]], BROWN);
      line([[9, 1.6], [13, -0.4], [16, 1.6], [20, -0.4], [23, 1]], PENCIL, true);
    }

    // Whose fault it is, crossed out: a red arrow arches from the words at
    // (`sx`, `sy`) down onto a mean face of radius `r` about (`x`, `y`).
    function culprit(sx, sy, x, y, r, d) {
      const line = (points, inks, curved, thick = 0.45) => stroke(points.map(([a, b]) => [x + a * r, y + b * r]), inks, d * thick, curved);
      line(Array.from({ length: 11 }, (_, k) => [Math.sin(k * Math.PI / 5), -Math.cos(k * Math.PI / 5)]), PENCIL, true);
      line([[-0.7, -0.7], [-0.6, -1.2], [-0.35, -0.95], [-0.15, -1.3], [0.1, -1], [0.35, -1.27], [0.5, -0.9], [0.75, -1.1], [0.72, -0.68]], PENCIL);
      // The features lie between the strokes of the X, so that he still scowls.
      for (const side of [-1, 1]) {
        line([[side * 0.7, -0.34], [side * 0.14, -0.02]], PENCIL, false, 0.7);
        line([[side * 0.46, -0.02], [side * 0.47, 0.2]], PENCIL, false, 0.7);
      }
      line([[-0.45, 0.77], [-0.25, 0.54], [0, 0.48], [0.25, 0.54], [0.45, 0.77]], PENCIL, true);
      line([[-0.45, 0.77], [-0.2, 0.72], [0, 0.71], [0.2, 0.72], [0.45, 0.77]], PENCIL, true);
      for (const tooth of [-0.2, 0, 0.2]) line([[tooth, 0.53], [tooth, 0.71]], PENCIL);
      line([[-0.85, -0.82], [0.83, 0.86]], RED, false, 0.75);
      line([[0.84, -0.84], [-0.86, 0.83]], RED, false, 0.75);
      const tx = x - r * 0.2, ty = y - r * 1.38, cx = sx + (tx - sx) * 0.72, cy = ty - d * 3;
      stroke([[sx, sy], [sx + (tx - sx) * 0.2, sy + (cy - sy) * 0.7], [cx, cy], [tx, ty]], RED, d * 0.55, true);
      // The head of the arrow lies along the way it arrives.
      const way = Math.atan2(ty - cy, tx - cx);
      const barb = (turn) => [tx - Math.cos(way + turn) * d * 4.5, ty - Math.sin(way + turn) * d * 4.5];
      stroke([barb(-0.55), [tx, ty], barb(0.55)], RED, d * 0.55, false);
    }

    // Stick men and a fence, as a boy draws them.
    function doodle(x, y, u) {
      const line = (points, inks, curved) => stroke(points.map(([a, b]) => [x + a * u, y + b * u]), inks, u * 0.45, curved);
      const man = (ox, inks, way) => {
        line([[ox, -7], [ox - 1.4, -5.4], [ox + 1.5, -5.5], [ox, -7]], inks);
        line([[ox - 1.8, -5.3], [ox + 1.9, -5.4]], inks);
        line([[ox, -5.4], [ox + 0.2, -2]], inks);
        line([[ox + 0.2, -2], [ox - 1.6, 1.4]], inks);
        line([[ox + 0.2, -2], [ox + 1.8, 1.4]], inks);
        line([[ox - way, -3.4], [ox + way * 4, -4.2]], inks);
      };
      man(0, GREEN, 1);
      for (let k = 0; k < 4; k++) line([[9 + k * 1.8, 1.4], [9 + k * 1.8, -5], [9.6 + k * 1.8, -6.2], [10.2 + k * 1.8, -5]], BROWN);
      line([[8, -1.4], [17, -2]], BROWN);
      man(23, BROWN, -1);
      line([[3, -8], [8, -11.5], [16, -11], [20, -8.6]], RED, true);
      line([[17.6, -9], [20.4, -8.4], [19.8, -11.2]], RED);
    }

    // His GameToy tipping into the rain barrel, as a boy draws it.
    function dunking(x, y, u) {
      const line = (points, inks, curved, thick = 0.45) => stroke(points.map(([a, b]) => [x + a * u, y + b * u]), inks, u * thick, curved);
      line([[10, -4.5], [10.8, 1.4], [19.2, 1.4], [20, -4.5]], BROWN);
      line([[10.5, -1.6], [19.5, -1.6]], PENCIL);
      line([[10, -4.5], [12.5, -5.3], [15, -4.4], [17.5, -5.3], [20, -4.5]], PENCIL, true);
      // The splash.
      for (const [ax, ay, bx, by] of [[11, -6, 9.2, -8], [19, -6, 20.8, -8], [12, -6.8, 11.4, -9.4], [18, -6.8, 18.6, -9.4]]) line([[ax, ay], [bx, by]], RED);
      // It, head over heels on the way down.
      line([[13, -12], [19, -10.6], [17.8, -6.8], [11.8, -8.2], [13, -12]], PENCIL, false, 0.6);
      line([[14.2, -10.7], [16.6, -10.1], [16.1, -8.4], [13.7, -9], [14.2, -10.7]], PENCIL);
      line([[17.5, -9.4], [17.7, -9]], RED, false, 0.8);
      // And the green man who threw it.
      line([[0, -7], [-1.4, -5.4], [1.5, -5.5], [0, -7]], GREEN);
      line([[-1.8, -5.3], [1.9, -5.4]], GREEN);
      line([[0, -5.4], [0.2, -2]], GREEN);
      line([[0.2, -2], [-1.6, 1.4]], GREEN);
      line([[0.2, -2], [1.8, 1.4]], GREEN);
      line([[0, -4], [2.4, -3.6], [4.4, -5.4]], GREEN);
      line([[3, -10.5], [7, -12.5], [11, -12]], RED, true);
      line([[9, -13.2], [11.4, -11.9], [9.2, -10.7]], RED);
    }

    const TITLE = entry.title || 'Day 4: Past the Fence';
    const BODY = entry.body || [
      'Mom says we are *NOT* ~alowed~ allowed past the back fence. But she never said anything about army men!',
      'The tan guys draged Dusty into the woods. Go get him!!',
    ];
    const margin = Math.round(width * 0.06) + Math.round(10 * s);
    // The big SOON!, this many pixels to a unit.
    const bigness = (u) => Math.min(u * 2.8, (width - margin - u * 3) / (WIDE + 1));
    // Where the body ends, ruled `lead` apart from line `from`, at `u`.
    const measure = (u, from) => {
      const lead = Math.round(15 * u);
      let y = lead * from;
      for (const text of BODY) y = write(text, margin, width - u * 3, y, u, lead, false) + lead;
      return y - lead + u * 4 + (entry.soon ? TALL * bigness(u) + u * 2 : 0);
    };
    // The drawings stand on the first ruled line that clears them, `rise` above
    // it, below writing that ends at `reach`: the broken kite, whose fault it was
    // and his face, or the stick men under a big SOON!, which keep their place.
    const blame = entry.doodle === 'kite';
    const aside = entry.aside || '*dont* *tell!!*';
    const said = (u) => aside.split(' ').reduce((sum, word) => sum + widthOf(word.replace(/\*/g, ''), u * 0.85, 1.3) + u * 2, 0);
    const scale = (u) => Math.min(u * 1.25, (width - margin - u * 5 - said(u)) / 50);
    const footing = (reach, u, rise) => Math.ceil((reach + rise) / Math.round(15 * u)) * Math.round(15 * u);
    // How tall the page must be to hold them, or 0 where they are only extras.
    const drawn = (reach, u) => (blame ? footing(reach, u, scale(u) * 31) + u * 2
      : entry.soon ? footing(reach, u, 14.5 * u) + u * 3 : 0);

    // The biggest handwriting that fits: with room left to doodle, else without,
    // else with no blank line under the title. Past that the page grows longer.
    let u = LEAST * s, from = 2, end = 0;
    search: for (const [line, room] of [[3, 34 * s], [3, 0], [2, 0]]) {
      for (let size = 3 * s; size >= LEAST * s - 1e-9; size -= 0.1 * s) {
        const reach = measure(size, line);
        const tall = drawn(reach, size) || reach + room;
        if (tall <= height && widthOf(TITLE, size * 1.15) < width - margin + size * 4) {
          [u, from, end] = [size, line, reach];
          break search;
        }
      }
    }
    const lead = Math.round(15 * u); // the ruled lines, and every line of writing rests on one
    const d = blame ? scale(u) : 0;

    // Writing can run a line past its measure, so it is drawn on more page than
    // is shown, then the page is cut to fit it.
    const rows = Math.round(Math.max(height, (end || measure(u, from)) + d * 34)) + lead * 4;
    const ctx = canvas.getContext('2d');
    Object.assign(sheet, { rows, img: ctx.createImageData(width, rows) });
    for (let y = 0; y < rows; y++) for (let x = 0; x < width; x++) set(x, y, PAPER);

    // The page: ruled lines, the red margin and ring holes.
    for (let y = lead + Math.round(u / 2); y < rows; y += lead) for (let x = 0; x < width; x++) set(x, y, RULE);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < Math.max(1, Math.round(2 * s)); x++) set(margin - u * 3 + x, y, MARGIN);
    }
    const hole = 4 * s;
    for (let y = 16 * s; y < rows; y += 34 * s) {
      for (let dy = -Math.ceil(hole); dy <= hole; dy++) {
        for (let dx = -Math.ceil(hole); dx <= hole; dx++) if (dx * dx + dy * dy <= hole * hole + 1) set(8 * s + dx, y + dy, 0x1f2416);
      }
    }

    // The title, gone over twice to make it bold.
    let x = margin;
    const base = lead;
    for (const word of TITLE.split(' ')) {
      for (const ch of word) x += glyph(ch, x, base + (x - margin) * -0.004, u * 1.12, PENCIL) + u * (0.6 + rnd());
      x += u * 3;
    }
    stroke([[margin - u, base + u * 3.2], [margin + (x - margin) * 0.5, base + u * 1.6], [x - u * 3, base + u * 2.4]], PENCIL, u * 0.5, true);

    let y = lead * from;
    for (const text of BODY) y = write(text, margin, width - u * 3, y, u, lead, true) + lead;
    let below = y - lead + u * 4; // the foot of the writing
    if (entry.soon) {
      const k = bigness(u);
      soon({ stroke, fill }, margin + (width - margin - WIDE * k) / 2, below + u, k, Math.max(3, Math.round(k * 0.6)));
      below += TALL * k + u * 2;
    }
    height = Math.max(height, Math.round(below));
    // What is left of the page gets drawn on, standing on the lowest line.
    let foot = Math.floor((height - u * 3) / lead) * lead;
    if (blame) {
      foot = footing(below, u, d * 31);
      height = Math.round(foot + u * 2); // the page ends just below them
      const left = margin + u * 2, at = left + d * 25;
      brokenKite(left, foot - d * 1.4, d);
      write(aside, at, width, foot, u * 0.85, lead, true);
      culprit(at + said(u) * 0.6, foot - u * 10 - d, at + said(u) + d * 13, foot - d * 12, d * 12, d);
    } else {
      if (entry.soon) {
        foot = Math.max(foot, footing(below, u, 14.5 * u));
        height = Math.max(height, Math.round(foot + u * 3));
      }
      const du = Math.min(u * 1.25, (foot - below) / 14.5);
      if (du > 1.6 * s) {
        (entry.doodle === 'gametoy' ? dunking : doodle)(margin + u * 2, foot - du * 1.4, du);
        const at = margin + du * 30;
        if (at + widthOf('dont tell', u) < width) write(aside, at, width, foot, u * 0.85, lead, true);
      }
    }
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${(width * block) / dpr}px`;
    canvas.style.height = `${(height * block) / dpr}px`;
    canvas.style.imageRendering = 'pixelated';
    ctx.putImageData(sheet.img, 0, 0);
  }

  root.Notebook = { page, soon: sticker };
})(window);
