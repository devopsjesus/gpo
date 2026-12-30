// Study only, for the /exp/ copy: fog of war, painted into the game's picture.
// What no green man has been near is black; what none can see now is darkened,
// and tan men there are not shown. It is kept by half tiles and drawn with smooth
// edges, all on whole game pixels.
(function () {
  const { W, H } = window.Sim;
  const PPT = 32, SIN = Math.sin(0.9);
  const SIGHT = 11; // tiles: further than a rifle carries, so nothing fires from the dark
  const CELL = 0.5, COLS = W / CELL, ROWS = H / CELL;
  const explored = new Uint8Array(COLS * ROWS), visible = new Uint8Array(COLS * ROWS);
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
          if (Math.hypot((c + 0.5) * CELL - u.x, (r + 0.5) * CELL - u.z) <= u.sight) visible[i] = explored[i] = 1;
        }
      }
    }
  }

  // Laid into the game's own picture, before its lighting: what nobody sees now
  // is darkened through the palette, so that it lies still on the ground, and
  // what nobody has seen is black. The edges run smoothly between the middles of
  // the squares. The pixels fogged are noted, so that no mist or firefly is drawn
  // over them.
  let fogged = null;
  function paint(screen, w, h, cx, cy) {
    const { DARKEN, ink } = window.View, black = ink(0);
    const tall = CELL * PPT * SIN, wide = CELL * PPT;
    if (fogged?.length !== screen.length) fogged = window.Fogged = new Uint8Array(screen.length);
    fogged.fill(0);
    const of = (map, c, r) => (r >= 0 && r < ROWS && c >= 0 && c < COLS ? map[r * COLS + c] : 0);
    for (let y = 0; y < h; y++) {
      const v = (y + cy + 0.5) / tall - 0.5, r = Math.floor(v), fz = v - r;
      let x = 0;
      while (x < w) {
        const c = Math.floor((x + cx + 0.5) / wide - 0.5);
        const end = Math.min(w, Math.ceil((c + 1.5) * wide - cx - 0.5));
        // The four squares round this stretch: often all alike.
        const seen = [of(visible, c, r), of(visible, c + 1, r), of(visible, c, r + 1), of(visible, c + 1, r + 1)];
        const known = [of(explored, c, r), of(explored, c + 1, r), of(explored, c, r + 1), of(explored, c + 1, r + 1)];
        const sum = seen[0] + seen[1] + seen[2] + seen[3], had = known[0] + known[1] + known[2] + known[3];
        if (sum === 4) x = end;
        else {
          const mix = (q, fx) => (q[0] * (1 - fx) + q[1] * fx) * (1 - fz) + (q[2] * (1 - fx) + q[3] * fx) * fz;
          for (; x < end; x++) {
            const fx = (x + cx + 0.5) / wide - 0.5 - c, p = y * w + x;
            if (sum && mix(seen, fx) >= 0.5) continue;
            fogged[p] = 1;
            screen[p] = had === 4 || (had && mix(known, fx) >= 0.5) ? DARKEN[screen[p]] : black;
          }
        }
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
