// Study only, for the /exp/ copy: fog of war, painted into the game's picture.
// What no green man has been near is black; what none can see now is darkened,
// and tan men there are not shown. Half a tile to a square, with ragged edges but
// no holes inside them, all on whole game pixels.
(function () {
  const { W, H } = window.Sim;
  const PPT = 32, SIN = Math.sin(0.9);
  const SIGHT = 11; // tiles: further than a rifle carries, so nothing fires from the dark
  const CELL = 0.5, COLS = W / CELL, ROWS = H / CELL;
  const explored = new Uint8Array(COLS * ROWS), visible = new Uint8Array(COLS * ROWS);
  const ragged = Float32Array.from({ length: COLS * ROWS }, (_, i) => {
    const n = Math.sin(i * 127.1 + Math.floor(i / COLS) * 311.7) * 43758.5453;
    return (n - Math.floor(n) - 0.5) * 1.2;
  });
  const HOLE = 12; // squares: any patch of fog this small, shut in, is filled
  const stack = new Int32Array(COLS * ROWS), met = new Uint8Array(COLS * ROWS), patch = new Int32Array(HOLE);
  const at = (x, z) => Math.min(ROWS - 1, Math.max(0, Math.floor(z / CELL))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor(x / CELL)));

  // `also` are other places seen just now: [{ x, z, sight }].
  function look(state, also = []) {
    visible.fill(0);
    const eyes = state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held').map((u) => ({ x: u.x, z: u.z, sight: SIGHT }));
    for (const u of [...eyes, ...also]) {
      const reach = Math.ceil((u.sight + 1) / CELL), cx = Math.floor(u.x / CELL), cz = Math.floor(u.z / CELL);
      for (let r = Math.max(0, cz - reach); r <= Math.min(ROWS - 1, cz + reach); r++) {
        for (let c = Math.max(0, cx - reach); c <= Math.min(COLS - 1, cx + reach); c++) {
          const i = r * COLS + c;
          if (Math.hypot((c + 0.5) * CELL - u.x, (r + 0.5) * CELL - u.z) + ragged[i] <= u.sight) visible[i] = 1;
        }
      }
    }
    mend(visible);
    for (let i = 0; i < visible.length; i++) explored[i] |= visible[i];
    mend(explored);
  }

  // Fills the stray squares the ragged edge leaves: small patches shut in on all
  // sides, and notches with three sides lit.
  function mend(map) {
    const n = map.length, side = (i, k) => (k === 0 ? (i % COLS ? i - 1 : -1) : k === 1 ? (i % COLS < COLS - 1 ? i + 1 : -1)
      : k === 2 ? i - COLS : i + COLS < n ? i + COLS : -1);
    met.set(map);
    for (let start = 0; start < n; start++) {
      if (met[start]) continue;
      let top = 0, size = 0;
      stack[top++] = start;
      met[start] = 1;
      while (top) {
        const i = stack[--top];
        if (size < HOLE) patch[size] = i;
        size++;
        for (let k = 0; k < 4; k++) {
          const j = side(i, k);
          if (j >= 0 && !met[j]) met[stack[top++] = j] = 1;
        }
      }
      if (size <= HOLE) for (let k = 0; k < size; k++) map[patch[k]] = 1;
    }
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < n; i++) {
        if (map[i]) continue;
        let lit = 0;
        for (let k = 0; k < 4; k++) lit += map[side(i, k)] || 0;
        if (lit >= 3) map[i] = 1, again = true;
      }
    }
  }

  // Laid into the game's own picture, before its lighting: what nobody sees now
  // is darkened through the palette, so that it lies still on the ground, and
  // what nobody has seen is black. The pixels fogged are noted, so that no mist
  // or firefly is drawn over them.
  let fogged = null;
  function paint(screen, w, h, cx, cy) {
    const { DARKEN, ink } = window.View, black = ink(0);
    const tall = CELL * PPT * SIN, wide = CELL * PPT;
    if (fogged?.length !== screen.length) fogged = window.Fogged = new Uint8Array(screen.length);
    fogged.fill(0);
    for (let y = 0; y < h; y++) {
      const r = Math.floor((y + cy) / tall);
      for (let c = Math.floor(cx / wide); c * wide - cx < w; c++) {
        const i = r >= 0 && r < ROWS && c >= 0 && c < COLS ? r * COLS + c : -1;
        if (i >= 0 && visible[i]) continue;
        const from = y * w + Math.max(0, c * wide - cx), to = y * w + Math.min(w, (c + 1) * wide - cx);
        fogged.fill(1, from, to);
        if (i < 0 || !explored[i]) screen.fill(black, from, to);
        else for (let p = from; p < to; p++) screen[p] = DARKEN[screen[p]];
      }
    }
  }
  window.FogPaint = (...args) => window.Fog.paint(...args);

  // The same over a minimap, laid in as the game draws it, under the frame round
  // the view: unseen tiles black, half-seen ones darkened through the palette.
  // `m` is where the map lies: `s` pixels to a tile, tile (0, 0) at (left, top).
  function coverMap(g, { s, left, top, x0, z0, wide, deep }) {
    const { DARKEN, SCREEN, ink } = window.View, W0 = g.canvas.width;
    const image = g.getImageData(0, 0, W0, g.canvas.height), words = new Uint32Array(image.data.buffer);
    const black = SCREEN[ink(0)], shade = new Map();
    const dim = (word) => {
      let made = shade.get(word);
      if (made === undefined) shade.set(word, made = SCREEN[DARKEN[ink(((word & 255) << 16) | (word & 0xff00) | ((word >> 16) & 255))]]);
      return made;
    };
    for (let z = z0; z < z0 + deep; z++) {
      for (let x = x0; x < x0 + wide; x++) {
        const i = at(x, z);
        if (visible[i]) continue;
        for (let py = top + z * s; py < top + (z + 1) * s; py++) {
          for (let px = left + x * s; px < left + (x + 1) * s; px++) {
            const p = py * W0 + px;
            words[p] = explored[i] ? dim(words[p]) : black;
          }
        }
      }
    }
    g.putImageData(image, 0, 0);
  }
  window.FogMap = (...args) => window.Fog.coverMap(...args);

  const hidden = new Set();
  // Takes tan men out of the picture while nobody can see them.
  function hide(state, view) {
    for (const u of state.units) {
      if (u.team !== 'tan' || !u.alive) continue;
      const unseen = !visible[at(u.x, u.z)];
      if (unseen === hidden.has(u.id)) continue;
      if (unseen) view.removeUnit(u.id);
      else view.addUnit(u);
      hidden[unseen ? 'add' : 'delete'](u.id);
    }
  }

  function reset() {
    explored.fill(0);
    visible.fill(0);
    hidden.clear();
  }

  window.Fog = {
    look, paint, coverMap, hide, reset,
    seen: (x, z) => !!explored[at(x, z)],
    sees: (x, z) => !!visible[at(x, z)],
    // A tan man nobody can see is left off the maps.
    hides: (u) => u.team === 'tan' && !visible[at(u.x, u.z)],
  };
})();
