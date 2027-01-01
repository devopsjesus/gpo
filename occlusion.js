// The big things painted into the ground hide whoever stands behind them. Each
// has a mask drawn from its model: at every pixel it covers, how far south its
// surface there lies. A man is hidden where that is south of where he stands.
// The masks are kept as runs down each column of pixels.
(function () {
  const { PPT, SIN } = window.Pixels;
  const QUARTER = (PPT * SIN) / 4; // screen pixels a quarter tile, north to south
  const SLACK = 3; // pixels, so that a man against a thing is not cut by it

  // `depth` is w by h from the field pixel (x0, y0): quarter tiles south plus
  // one, or 0 where nothing is.
  function mask({ depth, x0, y0, w, h }) {
    const start = new Uint32Array(w + 1), ys = [], lens = [], rows = [];
    for (let x = 0; x < w; x++) {
      start[x] = ys.length;
      for (let y = 0, n; y < h; y += n) {
        const q = depth[y * w + x];
        for (n = 1; n < 255 && y + n < h && depth[(y + n) * w + x] === q; n++);
        if (!q) continue;
        ys.push(y0 + y);
        lens.push(n);
        rows.push(q - 1);
      }
    }
    start[w] = ys.length;
    // Signed: the tallest things show above the map's top edge.
    return { x0, y0, w, h, start, ys: Int16Array.from(ys), lens: Uint8Array.from(lens), rows: Uint8Array.from(rows) };
  }

  const STRIP = 6; // strips of 64 pixels, so that few masks are tried for one

  function create(depths) {
    const masks = depths.map(mask), strips = [];
    for (const m of masks) {
      for (let s = m.x0 >> STRIP; s <= (m.x0 + m.w - 1) >> STRIP; s++) (strips[s] || (strips[s] = [])).push(m);
    }
    // Whether the pixel (x, y) of the field, of something standing on the ground
    // at pixel row `row`, is behind a thing. What is below that row lies on the
    // ground further south.
    function hides(x, y, row) {
      const strip = strips[x >> STRIP];
      if (!strip) return false;
      const at = Math.max(row, y) + SLACK;
      for (const m of strip) {
        const c = x - m.x0;
        if (c < 0 || c >= m.w || y < m.y0 || y >= m.y0 + m.h) continue;
        // The column's runs do not overlap: only the last to start by y can hold it.
        let k = m.start[c];
        for (let end = m.start[c + 1]; k < end;) {
          const mid = (k + end) >> 1;
          if (m.ys[mid] <= y) k = mid + 1;
          else end = mid;
        }
        if (k-- > m.start[c] && y < m.ys[k] + m.lens[k] && m.rows[k] * QUARTER > at) return true;
      }
      return false;
    }
    // Whether anything drawn in this box of the field's pixels could be hidden.
    const near = (x0, y0, x1, y1) => masks.some((m) => x1 > m.x0 && x0 < m.x0 + m.w && y1 > m.y0 && y0 < m.y0 + m.h);
    const bytes = masks.reduce((n, m) => n + m.start.byteLength + m.ys.byteLength + m.lens.byteLength + m.rows.byteLength, 0);
    return { hides, near, bytes };
  }

  window.Occlusion = { create };
})();
