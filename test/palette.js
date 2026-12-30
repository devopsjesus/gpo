// The game's screen scale, its 256-colour palette and the lookup tables made
// from it, and the pixel steps that turn a picture into a sprite.
(function () {
  const { W, H } = window.Sim;
  const PPT = 32; // game pixels per tile
  const PITCH = 0.9, SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
  const COLORS = { green: 0x78a83a, tan: 0xccb88c };
  const TAN_LIGHT = 1.65; // how much paler a tan man is than a green one
  const TAN_SHADE = 1.35; // above 1 deepens a tan man's shadows, keeping his lights
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  // ---------- palette ----------
  // The game's own 256 colours: sixteen ramps of sixteen shades. Index 0 is clear.
  const RAMPS = [
    0xc8c8c0, 0xaaa290, 0x7a8a52, 0x94905a, 0x426c48, 0x668240, 0x9ccc50, 0x80a042,
    0xe4762e, 0xb44c28, 0xa48464, 0xa2724a, 0xccb88c, 0x4a78a8, 0xffb434, 0xfff0a4,
  ];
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
  // The ramps hold no true red. The darkest step of most ramps is the same
  // near-black, so four of those become reds (for toy bricks), and one near-white
  // becomes the pure red of the sight.
  [[120, 14, 10], [158, 22, 14], [196, 34, 20], [228, 62, 40]].forEach((red, i) => { palette[16 * (i + 1)] = red; });
  palette[255] = [255, 28, 20];

  // Nearest palette entry for every 5-bit colour, so lookups are instant.
  const cube = new Uint8Array(32768);
  for (let i = 0; i < 32768; i++) {
    const r = ((i >> 10) << 3) + 4, g = (((i >> 5) & 31) << 3) + 4, b = ((i & 31) << 3) + 4;
    let best = 1, low = Infinity;
    for (let p = 1; p < 256; p++) {
      const c = palette[p];
      const d = 3 * (r - c[0]) ** 2 + 4 * (g - c[1]) ** 2 + 2 * (b - c[2]) ** 2;
      if (d < low) { low = d; best = p; }
    }
    cube[i] = best;
  }
  const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  const nearest = (r, g, b) => cube[((clamp255(r) >> 3) << 10) | ((clamp255(g) >> 3) << 5) | (clamp255(b) >> 3)];
  const ink = (hex) => nearest((hex >> 16) & 255, (hex >> 8) & 255, hex & 255);
  // The palette colour nearest a given one, for drawing outside the 8-bit screen.
  const css = (hex) => `rgb(${palette[ink(hex)].join()})`;

  const table = (change) => Uint8Array.from(palette, (c, i) => (i ? nearest(...c.map(change)) : 0));
  const DARKEN = table((v) => Math.round(v * 0.55));
  const DIM = table((v) => Math.round(v * 0.8));
  const HIGHLIGHT = table((v, k) => Math.round(v * 0.6 + [255, 240, 140][k] * 0.4));
  // Little-endian RGBA for putImageData.
  const SCREEN = Uint32Array.from(palette, ([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0);

  // Tan men are the green men recoloured step for step, so they are moulded
  // alike. Pale plastic washes its own shading out, so theirs is stretched.
  const TAN_SWAP = (() => {
    const first = 16 * RAMPS.indexOf(COLORS.tan), tans = palette.slice(first, first + 16);
    const bright = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
    const PEAK = 200; // about the brightest a tan man gets
    return Uint8Array.from(palette, (c, i) => {
      if (!i) return 0;
      const want = PEAK * Math.min(1, (bright(c) * TAN_LIGHT) / PEAK) ** TAN_SHADE;
      const gap = (tan) => Math.abs(bright(tan) - want);
      return first + tans.reduce((best, tan, k) => (gap(tan) < gap(tans[best]) ? k : best), 0);
    });
  })();

  // Converts rendered RGBA to palette indices with a little ordered dithering.
  // The pattern is fixed to the image, so it moves with the picture.
  function toIndices(data, w, h, dither = 14) {
    const out = new Uint8Array(w * h);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const j = i * 4;
        if (!data[j + 3]) continue;
        const t = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * dither;
        const l = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
        const tone = (v) => Math.round(l + (v - l) * 0.85 + t);
        out[i] = nearest(tone(data[j]), tone(data[j + 1]), tone(data[j + 2]));
      }
    }
    return out;
  }

  // Tidies a sprite as a pixel artist would: no loose specks, one-pixel whiskers,
  // pinholes or lone pixels that are far lighter or darker than their neighbours.
  function tidy(pix, w, h) {
    const around = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    const sides = [-1, 1, -w, w];
    const inner = (i) => i % w > 0 && i % w < w - 1 && i >= w && i < w * (h - 1);
    const seen = new Uint8Array(w * h);
    for (let i = 0; i < pix.length; i++) {
      if (!pix[i] || seen[i]) continue;
      const group = [i];
      seen[i] = 1;
      for (let k = 0; k < group.length; k++) {
        if (!inner(group[k])) continue;
        for (const d of around) {
          const j = group[k] + d;
          if (pix[j] && !seen[j]) {
            seen[j] = 1;
            group.push(j);
          }
        }
      }
      if (group.length < 8) for (const j of group) pix[j] = 0;
    }
    for (let i = 0; i < pix.length; i++) {
      if (!pix[i] || !inner(i)) continue;
      let friends = 0;
      for (let k = 0; k < 8 && friends < 2; k++) if (pix[i + around[k]]) friends++;
      if (friends < 2) pix[i] = 0;
    }
    const near = [0, 0, 0, 0];
    for (let i = w; i < w * (h - 1); i++) {
      if (!pix[i - 1] || !pix[i + 1] || !pix[i - w] || !pix[i + w] || !inner(i)) continue;
      // The four beside it, from darkest to lightest.
      for (let k = 0; k < 4; k++) {
        const c = pix[i + sides[k]];
        let at = k;
        while (at && LUMA[near[at - 1]] > LUMA[c]) { near[at] = near[at - 1]; at--; }
        near[at] = c;
      }
      const own = pix[i] ? LUMA[pix[i]] : null;
      if (own === null || own > LUMA[near[3]] + 150 || own < LUMA[near[0]] - 150) pix[i] = near[1];
    }
    return pix;
  }
  const LUMA = Uint16Array.from(palette, ([r, g, b]) => 3 * r + 6 * g + b);

  // Cuts a layer down to its used pixels and remembers the anchor offset.
  function crop(pixels, w, h, ax, ay) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!pixels[y * w + x]) continue;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    if (x1 < 0) return null;
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, pix = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) pix.set(pixels.subarray((y + y0) * w + x0, (y + y0) * w + x0 + cw), y * cw);
    return { pix, w: cw, h: ch, x: x0 - ax, y: y0 - ay };
  }

  // Reads pictures packed by tools/bake.py: each cache's entries as JSON, with
  // their pixels gathered in one block.
  function unpackArt({ maps, pixels }) {
    const raw = atob(pixels), block = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) block[i] = raw.charCodeAt(i);
    return JSON.parse(maps, (key, v) => (v && v.$ ? block.subarray(v.$[0], v.$[0] + v.$[1]) : v));
  }

  // The pixels of the field that `bounds` [x, z, width, depth] covers, or all.
  const areaOf = (bounds) => {
    const [x, z, w, d] = bounds || [0, 0, W, H];
    return { x: x * PPT, y: Math.round(z * PPT * SIN), w: w * PPT, h: Math.round(d * PPT * SIN) };
  };

  window.Pixels = { PPT, PITCH, SIN, COS, BAYER, COLORS, palette, nearest, ink, css, DARKEN, DIM, HIGHLIGHT, SCREEN, TAN_SWAP, toIndices, tidy, crop, unpackArt, areaOf };
})();
