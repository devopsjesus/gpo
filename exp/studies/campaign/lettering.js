// Study only, for docs/campaign-plan.md: chunky box-art lettering in the manner
// of the title (logo.js), drawn in hard pixels and snapped to the game's palette.
(function (root) {
  // The game's 256 colours, made as view.js makes them.
  const RAMPS = [0xc8c8c0, 0xaaa290, 0x7a8a52, 0x94905a, 0x426c48, 0x668240, 0x9ccc50, 0x80a042,
    0xe4762e, 0xb44c28, 0xa48464, 0xa2724a, 0xccb88c, 0x4a78a8, 0xffb434, 0xfff0a4];
  const palette = [];
  for (const base of RAMPS) {
    for (let s = 0; s < 16; s++) {
      const k = (s + 0.4) / 12.5, wash = Math.max(0, k - 1) * 0.9;
      palette.push([16, 8, 0].map((shift) => {
        const v = Math.min(255, ((base >> shift) & 255) * Math.min(1, k));
        return Math.round(v + (255 - v) * wash);
      }));
    }
  }
  palette[0] = [0, 0, 0];
  [[120, 14, 10], [158, 22, 14], [196, 34, 20], [228, 62, 40]].forEach((red, i) => { palette[16 * (i + 1)] = red; });
  palette[255] = [255, 28, 20];
  const memo = new Map();
  function snap(hex) {
    let found = memo.get(hex);
    if (!found) {
      const r = hex >> 16, g = (hex >> 8) & 255, b = hex & 255;
      let low = Infinity;
      for (let p = 1; p < 256; p++) {
        const c = palette[p], d = 3 * (r - c[0]) ** 2 + 4 * (g - c[1]) ** 2 + 2 * (b - c[2]) ** 2;
        if (d < low) { low = d; found = c; }
      }
      memo.set(hex, found);
    }
    return found;
  }

  // Letters on a grid 14 units tall: width, the outline, its holes, and any
  // solid tail drawn on top. The first thirteen are the title's own.
  const B = 3.4, T = 1.2;
  const GLYPHS = {
    G: [12, [[0, 0, B], [12, 0, B], [12, 4.4], [8.3, 4.4], [8.3, 3.3, T], [3.6, 3.3, T], [3.6, 10.7, T], [8.3, 10.7, T], [8.3, 9.4], [6, 9.4], [6, 6.4], [12, 6.4], [12, 14, B], [0, 14, B]]],
    O: [12, [[0, 0, B], [12, 0, B], [12, 14, B], [0, 14, B]], [[[3.6, 3.2, T], [8.4, 3.2, T], [8.4, 10.8, T], [3.6, 10.8, T]]]],
    P: [11, [[0, 0, T], [11, 0, B], [11, 10, B], [4, 10], [4, 14], [0, 14]], [[[3.8, 3], [7.6, 3, T], [7.6, 7, T], [3.8, 7]]]],
    L: [8.6, [[0, 0], [4.2, 0], [4.2, 10.4], [8.6, 10.4], [8.6, 14], [0, 14]]],
    A: [12, [[0, 14], [0, 0, B], [12, 0, B], [12, 14], [8.4, 14], [8.4, 10.8], [3.6, 10.8], [3.6, 14]], [[[3.6, 3.2, T], [8.4, 3.2, T], [8.4, 7.4], [3.6, 7.4]]]],
    Y: [12, [[0, 0], [4.3, 0], [6, 3.8], [7.7, 0], [12, 0], [12, 1.6], [8.1, 8.8], [8.1, 14], [3.9, 14], [3.9, 8.8], [0, 1.6]]],
    U: [12, [[0, 0], [3.9, 0], [3.9, 10.6, T], [8.1, 10.6, T], [8.1, 0], [12, 0], [12, 14, B], [0, 14, B]]],
    T: [11, [[0, 0], [11, 0], [11, 4], [7.6, 4], [7.6, 14], [3.4, 14], [3.4, 4], [0, 4]]],
    S: [11, [[0, 0, B], [11, 0, B], [11, 3.4], [4, 3.4], [4, 5.6], [11, 5.6, B], [11, 14, B], [0, 14, B], [0, 10.6], [7, 10.6], [7, 8.4], [0, 8.4, B]]],
    I: [4.3, [[0, 0], [4.3, 0], [4.3, 14], [0, 14]]],
    D: [12, [[0, 0], [12, 0, 4.6], [12, 14, 4.6], [0, 14]], [[[3.8, 3.3], [8.4, 3.3, 1.8], [8.4, 10.7, 1.8], [3.8, 10.7]]]],
    E: [9.5, [[0, 0], [9.5, 0], [9.5, 3.4], [4, 3.4], [4, 5.6], [8.7, 5.6], [8.7, 8.4], [4, 8.4], [4, 10.6], [9.5, 10.6], [9.5, 14], [0, 14]]],
    '!': [4.6, [[0, 0], [4.6, 0], [3.8, 9.4], [0.8, 9.4]], [], [[[0.2, 10.8], [4.4, 10.8], [4.4, 14], [0.2, 14]]]],
    B: [11.5, [[0, 0], [11.5, 0, 4], [11.5, 6.2, 2], [10.4, 7], [11.5, 7.8, 2], [11.5, 14, 4], [0, 14]], [[[3.8, 3], [7.8, 3, 1], [7.8, 5.6, 1], [3.8, 5.6]], [[3.8, 8.4], [7.8, 8.4, 1], [7.8, 11, 1], [3.8, 11]]]],
    C: [11, [[0, 0, B], [11, 0, B], [11, 4.4], [7.4, 4.4], [7.4, 3.3, T], [3.8, 3.3, T], [3.8, 10.7, T], [7.4, 10.7, T], [7.4, 9.6], [11, 9.6], [11, 14, B], [0, 14, B]]],
    F: [9.5, [[0, 0], [9.5, 0], [9.5, 3.4], [4, 3.4], [4, 5.6], [8.7, 5.6], [8.7, 8.4], [4, 8.4], [4, 14], [0, 14]]],
    H: [12, [[0, 0], [3.9, 0], [3.9, 5.2], [8.1, 5.2], [8.1, 0], [12, 0], [12, 14], [8.1, 14], [8.1, 8.8], [3.9, 8.8], [3.9, 14], [0, 14]]],
    K: [11.6, [[0, 0], [4, 0], [4, 4.8], [7.2, 0], [11.6, 0], [7.4, 6.6], [11.6, 14], [7.2, 14], [4, 8.8], [4, 14], [0, 14]]],
    M: [14, [[0, 14], [0, 0], [4.6, 0], [7, 4.8], [9.4, 0], [14, 0], [14, 14], [10.4, 14], [10.4, 6.4], [8.4, 10], [5.6, 10], [3.6, 6.4], [3.6, 14]]],
    N: [12, [[0, 14], [0, 0], [4, 0], [8.4, 6.8], [8.4, 0], [12, 0], [12, 14], [8, 14], [3.6, 7.2], [3.6, 14]]],
    Q: [12.4, [[0, 0, B], [12, 0, B], [12, 14, B], [0, 14, B]], [[[3.6, 3.2, T], [8.4, 3.2, T], [8.4, 10.8, T], [3.6, 10.8, T]]], [[[6, 8], [9.2, 8], [13, 14.4], [9.6, 14.4]]]],
    R: [11.5, [[0, 0], [11.5, 0, 4], [11.5, 8, 3], [9.2, 9.2], [11.6, 14], [7.4, 14], [5.6, 9.8], [3.8, 9.8], [3.8, 14], [0, 14]], [[[3.8, 3.2], [7.8, 3.2, 1], [7.8, 6.6, 1], [3.8, 6.6]]]],
    V: [12, [[0, 0], [4, 0], [6, 8.4], [8, 0], [12, 0], [8.2, 14], [3.8, 14]]],
    W: [16, [[0, 0], [3.8, 0], [4.8, 8], [6.4, 2], [9.6, 2], [11.2, 8], [12.2, 0], [16, 0], [13.6, 14], [10, 14], [8, 7.6], [6, 14], [2.4, 14]]],
    X: [12, [[0, 0], [4.2, 0], [6, 3.8], [7.8, 0], [12, 0], [8.4, 7], [12, 14], [7.8, 14], [6, 10.2], [4.2, 14], [0, 14], [3.6, 7]]],
    ' ': [5, null],
  };

  // Colour bands from the top of a letter (0) to its foot (1), then the lit and
  // shaded edges and the extruded sides.
  const STYLES = {
    chrome: {
      bands: [[0, 0x1a3c94], [0.2, 0x285cba], [0.33, 0x4482da], [0.42, 0x74acf0], [0.48, 0xffffff], [0.54, 0x5c2c08], [0.66, 0x944e0a], [0.76, 0xcc7e10], [0.86, 0xf2ae20], [0.94, 0xffda50]],
      light: 0xffffff, shade: 0x3a1a04, side: 0x9a2414, deep: 0x440a04,
    },
    fire: {
      bands: [[0, 0xfffbc0], [0.14, 0xffe030], [0.34, 0xffa214], [0.52, 0xf8601a], [0.7, 0xe0281a], [0.86, 0xb01008]],
      light: 0xffffe0, shade: 0x560402, side: 0x5a1a08, deep: 0x2a0802,
    },
    gold: {
      bands: [[0, 0xfff4ac], [0.3, 0xffda50], [0.62, 0xf2ae20], [0.82, 0xcc7e10]],
      light: 0xffffff, shade: 0x5c2c08, side: 0x6a3406, deep: 0x2c1406,
    },
    green: {
      bands: [[0, 0xc8f080], [0.25, 0x9cc850], [0.6, 0x70943a], [0.85, 0x4a6a24]],
      light: 0xe2f296, shade: 0x1c2a0e, side: 0x36501c, deep: 0x1c2a0e,
    },
  };
  const INK = 0x0c0806;

  function trace(ctx, points, k, ox, oy, slant, sy) {
    const at = ([x, y]) => [ox + x * k + slant * (14 - y) * sy, oy + y * sy];
    const n = points.length;
    points.forEach((p, i) => {
      const size = (p[2] || 0) * k * 0.8, here = at(p);
      const toward = (q) => {
        const to = at(q), len = Math.hypot(to[0] - here[0], to[1] - here[1]) || 1, d = Math.min(size, len / 2) / len;
        return [here[0] + (to[0] - here[0]) * d, here[1] + (to[1] - here[1]) * d];
      };
      const start = size ? toward(points[(i + n - 1) % n]) : here;
      ctx[i ? 'lineTo' : 'moveTo'](...start);
      if (size) ctx.lineTo(...toward(points[(i + 1) % n]));
    });
    ctx.closePath();
  }

  // Draws `text` onto a new canvas, `tall` pixels high in its letters.
  function draw(text, { style = 'chrome', tall = 28, depth = Math.max(2, Math.round(tall / 9)), slant = 0.18, sparkle = true, narrow = 1 } = {}) {
    const look = STYLES[style], sy = tall / 14, k = sy * 0.9 * narrow;
    const gap = Math.max(2, Math.round(tall / 12));
    const widths = [...text].map((ch) => GLYPHS[ch][0] * k);
    const pad = 3, W = Math.ceil(widths.reduce((s, w) => s + w + gap, 0) + slant * tall + depth + pad * 2);
    const H = Math.ceil(tall + depth + pad * 2 + 1);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const out = ctx.createImageData(W, H);
    const put = (i, hex) => { out.data.set([...snap(hex), 255], i * 4); };
    let pen = pad;
    [...text].forEach((ch, n) => {
      const [, outer, holes = [], extra = []] = GLYPHS[ch];
      if (outer) {
        ctx.clearRect(0, 0, W, H);
        ctx.beginPath();
        trace(ctx, outer, k, pen, pad, slant, sy);
        for (const hole of holes) trace(ctx, hole, k, pen, pad, slant, sy);
        ctx.fill('evenodd');
        for (const solid of extra) {
          ctx.beginPath();
          trace(ctx, solid, k, pen, pad, slant, sy);
          ctx.fill();
        }
        const data = ctx.getImageData(0, 0, W, H).data;
        const face = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) face[i] = data[i * 4 + 3] > 127 ? 1 : 0;
        const solid = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) {
          if (!face[i]) continue;
          for (let d = 0; d <= depth; d++) solid[i + d * W + Math.ceil(d / 2)] = 1;
        }
        // A hard black line round the whole moulding, then its sides, then its face.
        for (let i = 0; i < W * H; i++) {
          if (solid[i]) continue;
          if ([-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1].some((d) => solid[i + d])) put(i, INK);
        }
        for (let i = 0; i < W * H; i++) if (solid[i] && !face[i]) put(i, solid[i - W - 1] && face[i - W - 1] ? look.side : look.deep);
        for (let i = 0; i < W * H; i++) {
          if (!face[i]) continue;
          const v = (Math.floor(i / W) - pad) / tall;
          let color = look.bands[0][1];
          for (const [from, c] of look.bands) if (v >= from) color = c;
          if (!face[i - W] || !face[i - 1]) color = look.light;
          else if (!face[i + W] || !face[i + 1]) color = look.shade;
          put(i, color);
        }
      }
      pen += widths[n] + gap;
    });
    // Glints on the letters themselves, as box art had them: out past a word's
    // end they would read as plus signs.
    if (sparkle) {
      for (const at of [0.08, 0.68]) {
        let x = Math.round(W * at), y = -1;
        for (; x < W && y < 0; x++) {
          for (let row = pad; row < pad + tall / 3; row++) {
            if (out.data[(row * W + x) * 4 + 3] && String(out.data.slice((row * W + x) * 4, (row * W + x) * 4 + 3)) === String(snap(look.light))) {
              y = row;
              break;
            }
          }
        }
        if (y < 0) continue;
        x--;
        for (let d = -2; d <= 2; d++) {
          if (x + d >= 0 && x + d < W) put(y * W + x + d, 0xffffff);
          if (y + d >= 0 && y + d < H) put((y + d) * W + x, 0xffffff);
        }
      }
    }
    ctx.clearRect(0, 0, W, H);
    ctx.putImageData(out, 0, 0);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    canvas.style.imageRendering = 'pixelated';
    canvas.setAttribute('aria-label', text);
    return canvas;
  }

  // A sticker starburst, `r` pixels out to its points.
  function burst(r, points = 14, fill = 0xffe030, edge = 0xc41608) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = r * 2 + 2;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / points) * Math.PI, d = i % 2 ? r * 0.72 : r;
      ctx[i ? 'lineTo' : 'moveTo'](r + 1 + Math.cos(a) * d, r + 1 + Math.sin(a) * d);
    }
    ctx.fill();
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const out = ctx.createImageData(canvas.width, canvas.height), W = canvas.width;
    const inside = (i) => data[i * 4 + 3] > 127;
    for (let i = 0; i < W * W; i++) {
      if (!inside(i)) continue;
      const rim = [-1, 1, -W, W, -2, 2, -2 * W, 2 * W].some((d) => !inside(i + d));
      out.data.set([...snap(rim ? edge : fill), 255], i * 4);
    }
    ctx.clearRect(0, 0, W, W);
    ctx.putImageData(out, 0, 0);
    canvas.style.width = canvas.style.height = `${W}px`;
    canvas.style.imageRendering = 'pixelated';
    return canvas;
  }

  root.Lettering = { draw, burst, snap };
})(window);
