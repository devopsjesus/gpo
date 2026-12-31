// Box-art lettering for the menus, in the manner of the title and with its
// letter shapes (logo.js), drawn in hard pixels from the game's palette. Load
// after logo.js and palette.js.
(function (root) {
  const { palette, ink } = root.Pixels;
  const rgb = (hex) => palette[ink(hex)];
  const B = 3.4, T = 1.2;
  // The letters the title does not use, on its grid 14 units tall: width, then
  // outlines and their holes. Q's tail lies over its ring, so it is drawn apart.
  const MORE = {
    B: [11.5, [[0, 0], [11.5, 0, 4], [11.5, 6.2, 2], [10.4, 7], [11.5, 7.8, 2], [11.5, 14, 4], [0, 14]], [[3.8, 3], [7.8, 3, 1], [7.8, 5.6, 1], [3.8, 5.6]], [[3.8, 8.4], [7.8, 8.4, 1], [7.8, 11, 1], [3.8, 11]]],
    C: [11, [[0, 0, B], [11, 0, B], [11, 4.4], [7.4, 4.4], [7.4, 3.3, T], [3.8, 3.3, T], [3.8, 10.7, T], [7.4, 10.7, T], [7.4, 9.6], [11, 9.6], [11, 14, B], [0, 14, B]]],
    H: [12, [[0, 0], [3.9, 0], [3.9, 5.2], [8.1, 5.2], [8.1, 0], [12, 0], [12, 14], [8.1, 14], [8.1, 8.8], [3.9, 8.8], [3.9, 14], [0, 14]]],
    K: [11.6, [[0, 0], [4, 0], [4, 4.8], [7.2, 0], [11.6, 0], [7.4, 6.6], [11.6, 14], [7.2, 14], [4, 8.8], [4, 14], [0, 14]]],
    M: [14, [[0, 14], [0, 0], [4.6, 0], [7, 4.8], [9.4, 0], [14, 0], [14, 14], [10.4, 14], [10.4, 6.4], [8.4, 10], [5.6, 10], [3.6, 6.4], [3.6, 14]]],
    N: [12, [[0, 14], [0, 0], [4, 0], [8.4, 6.8], [8.4, 0], [12, 0], [12, 14], [8, 14], [3.6, 7.2], [3.6, 14]]],
    Q: [12.4, [[0, 0, B], [12, 0, B], [12, 14, B], [0, 14, B]], [[3.6, 3.2, T], [8.4, 3.2, T], [8.4, 10.8, T], [3.6, 10.8, T]]],
    R: [11.5, [[0, 0], [11.5, 0, 4], [11.5, 8, 3], [9.2, 9.2], [11.6, 14], [7.4, 14], [5.6, 9.8], [3.8, 9.8], [3.8, 14], [0, 14]], [[3.8, 3.2], [7.8, 3.2, 1], [7.8, 6.6, 1], [3.8, 6.6]]],
    V: [12, [[0, 0], [4, 0], [6, 8.4], [8, 0], [12, 0], [8.2, 14], [3.8, 14]]],
    W: [16, [[0, 0], [3.8, 0], [4.8, 8], [6.4, 2], [9.6, 2], [11.2, 8], [12.2, 0], [16, 0], [13.6, 14], [10, 14], [8, 7.6], [6, 14], [2.4, 14]]],
    ' ': [5],
  };
  const TAILS = { Q: [[6, 8], [9.2, 8], [13, 14.4], [9.6, 14.4]] };
  const glyph = (ch) => MORE[ch] || root.Logo.glyphs[ch];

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
  const OUTLINE = 0x0c0806;
  const SLANT = 0.18;

  // Adds one outline to the path, slanted, with its marked corners cut off.
  function trace(ctx, points, k, ox, oy, sy) {
    const at = ([x, y]) => [ox + x * k + SLANT * (14 - y) * sy, oy + y * sy];
    const n = points.length;
    points.forEach((p, i) => {
      const size = (p[2] || 0) * k * 0.8, here = at(p);
      const toward = (q) => {
        const to = at(q), length = Math.hypot(to[0] - here[0], to[1] - here[1]) || 1, d = Math.min(size, length / 2) / length;
        return [here[0] + (to[0] - here[0]) * d, here[1] + (to[1] - here[1]) * d];
      };
      const start = size ? toward(points[(i + n - 1) % n]) : here;
      ctx[i ? 'lineTo' : 'moveTo'](...start);
      if (size) ctx.lineTo(...toward(points[(i + 1) % n]));
    });
    ctx.closePath();
  }

  // A canvas shown one of its pixels to a CSS pixel, so its edges stay hard.
  function canvas(width, height) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    Object.assign(c.style, { width: `${width}px`, height: `${height}px`, imageRendering: 'pixelated' });
    return c;
  }

  // `text` on a new canvas, its letters `tall` pixels high.
  function draw(text, { style = 'gold', tall = 28 } = {}) {
    const look = STYLES[style], sy = tall / 14, k = sy * 0.9, depth = Math.max(2, Math.round(tall / 9));
    const gap = Math.max(2, Math.round(tall / 12)), pad = 3;
    const widths = [...text].map((ch) => glyph(ch)[0] * k);
    const W = Math.ceil(widths.reduce((sum, w) => sum + w + gap, 0) + SLANT * tall + depth + pad * 2);
    const H = Math.ceil(tall + depth + pad * 2 + 1);
    const made = canvas(W, H);
    made.setAttribute('role', 'img');
    made.setAttribute('aria-label', text);
    const ctx = made.getContext('2d', { willReadFrequently: true });
    const out = ctx.createImageData(W, H);
    const put = (i, hex) => out.data.set([...rgb(hex), 255], i * 4);
    let pen = pad;
    [...text].forEach((ch, n) => {
      const [, ...outlines] = glyph(ch);
      if (outlines.length) {
        const cover = (paths) => {
          ctx.clearRect(0, 0, W, H);
          ctx.beginPath();
          for (const path of paths) trace(ctx, path, k, pen, pad, sy);
          ctx.fill('evenodd');
          const data = ctx.getImageData(0, 0, W, H).data;
          return Uint8Array.from({ length: W * H }, (_, i) => (data[i * 4 + 3] > 127 ? 1 : 0));
        };
        const face = cover(outlines);
        if (TAILS[ch]) cover([TAILS[ch]]).forEach((on, i) => { if (on) face[i] = 1; });
        const solid = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) {
          if (face[i]) for (let d = 0; d <= depth; d++) solid[i + d * W + Math.ceil(d / 2)] = 1;
        }
        // A hard black line round the whole moulding, then its sides, then its face.
        for (let i = 0; i < W * H; i++) {
          if (!solid[i] && [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1].some((d) => solid[i + d])) put(i, OUTLINE);
        }
        for (let i = 0; i < W * H; i++) if (solid[i] && !face[i]) put(i, face[i - W - 1] ? look.side : look.deep);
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
    ctx.clearRect(0, 0, W, H);
    ctx.putImageData(out, 0, 0);
    return made;
  }

  // A sticker starburst, `r` pixels out to its points.
  function burst(r, points = 16, fill = 0xffb434, edge = 0xc41608) {
    const size = r * 2 + 2, made = canvas(size, size);
    const ctx = made.getContext('2d', { willReadFrequently: true });
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / points) * Math.PI, d = i % 2 ? r * 0.72 : r;
      ctx[i ? 'lineTo' : 'moveTo'](r + 1 + Math.cos(a) * d, r + 1 + Math.sin(a) * d);
    }
    ctx.fill();
    const data = ctx.getImageData(0, 0, size, size).data;
    const out = ctx.createImageData(size, size);
    const inside = (i) => data[i * 4 + 3] > 127;
    for (let i = 0; i < size * size; i++) {
      if (!inside(i)) continue;
      const rim = [-1, 1, -size, size, -2, 2, -2 * size, 2 * size].some((d) => !inside(i + d));
      out.data.set([...rgb(rim ? edge : fill), 255], i * 4);
    }
    ctx.putImageData(out, 0, 0);
    return made;
  }

  root.Lettering = { draw, burst };
})(window);
