// Study only, for the /exp/ copy: fog of war, painted into the game's picture.
// What no green man has been near is black; what none can see now is darkened,
// and tan men there are not shown. Half a tile to a square, with ragged edges,
// all on whole game pixels.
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
          if (Math.hypot((c + 0.5) * CELL - u.x, (r + 0.5) * CELL - u.z) + ragged[i] <= u.sight) visible[i] = explored[i] = 1;
        }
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

  // The same over a minimap, which the game has just drawn.
  function coverMap(canvas, state, view) {
    const s = 2 * Math.floor(Math.min(canvas.width / W, canvas.height / H) / 2);
    const left = Math.floor((canvas.width - W * s) / 2), top = Math.floor((canvas.height - H * s) / 2);
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    for (let z = 0; z < H; z++) {
      for (let x = 0; x < W; x++) {
        const i = at(x, z);
        if (!explored[i]) g.fillRect(left + x * s, top + z * s, s, s);
        else if (!visible[i]) g.fillRect(left + x * s, top + z * s, s / 2, s / 2);
      }
    }
    // Tan men out of sight are painted out.
    g.fillStyle = '#34481c';
    for (const u of state.units) {
      if (u.alive && u.team === 'tan' && explored[at(u.x, u.z)] && !visible[at(u.x, u.z)]) {
        g.fillRect(left + Math.round(u.x * s) - s - 1, top + Math.round(u.z * s) - s - 1, 2 * s + 2, 2 * s + 2);
      }
    }
    // The frame round what is in view goes back on top.
    const { width, depth } = view.extent();
    const x = left + Math.round((view.focus.x - width / 2) * s), y = top + Math.round((view.focus.z - depth / 2) * s);
    const w = Math.round(width * s), h = Math.round(depth * s);
    g.fillStyle = '#fff';
    for (const edge of [[x, y, w, 2], [x, y + h - 2, w, 2], [x, y, 2, h], [x + w - 2, y, 2, h]]) g.fillRect(...edge);
  }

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
  };
})();
