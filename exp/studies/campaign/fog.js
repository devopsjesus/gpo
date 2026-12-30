// Study only, for the /exp/ copy: fog of war, laid over the game's picture. What
// no green man has been near is black; what none can see now is stippled, and
// tan men there are not shown. Half a tile to a square, with ragged edges, all on
// whole game pixels.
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

  // A thing that stands up is drawn over the ground to its north, so once any of
  // its foot is seen, all of it is: [x, z, wide, deep, high] each.
  let tall = [];
  function lookUp([x, z, wide, deep, high]) {
    const cols = [Math.max(0, Math.floor((x - wide / 2) / CELL)), Math.min(COLS - 1, Math.floor((x + wide / 2) / CELL))];
    const rows = (from, to) => [Math.max(0, Math.floor(from / CELL)), Math.min(ROWS - 1, Math.floor(to / CELL))];
    const any = ([r0, r1]) => {
      for (let r = r0; r <= r1; r++) {
        for (let c = cols[0]; c <= cols[1]; c++) if (visible[r * COLS + c]) return true;
      }
      return false;
    };
    if (!any(rows(z - deep / 2, z + deep / 2 + 1))) return;
    const [r0, r1] = rows(z - deep / 2 - high * 1.2, z + deep / 2 + 2);
    for (let r = r0; r <= r1; r++) {
      for (let c = cols[0]; c <= cols[1]; c++) visible[r * COLS + c] = explored[r * COLS + c] = 1;
    }
  }

  function look(state) {
    visible.fill(0);
    for (const u of state.units) {
      if (!u.alive || u.team !== 'green' || u.order === 'held') continue;
      const reach = Math.ceil((SIGHT + 1) / CELL), cx = Math.floor(u.x / CELL), cz = Math.floor(u.z / CELL);
      for (let r = Math.max(0, cz - reach); r <= Math.min(ROWS - 1, cz + reach); r++) {
        for (let c = Math.max(0, cx - reach); c <= Math.min(COLS - 1, cx + reach); c++) {
          const i = r * COLS + c;
          if (Math.hypot((c + 0.5) * CELL - u.x, (r + 0.5) * CELL - u.z) + ragged[i] <= SIGHT) visible[i] = explored[i] = 1;
        }
      }
    }
    tall.forEach(lookUp);
  }

  let layer = null, stipple = null;
  function cover(view) {
    const game = document.getElementById('game');
    if (!layer) {
      layer = document.createElement('canvas');
      layer.id = 'fog';
      layer.style.cssText = 'position:fixed;pointer-events:none;image-rendering:pixelated';
      game.after(layer);
    }
    const g = layer.getContext('2d');
    if (layer.width !== game.width || layer.height !== game.height || !stipple) {
      layer.width = game.width;
      layer.height = game.height;
      const dots = document.createElement('canvas');
      dots.width = dots.height = 2;
      const d = dots.getContext('2d');
      d.fillRect(0, 0, 1, 1);
      d.fillRect(1, 1, 1, 1);
      stipple = g.createPattern(dots, 'repeat');
    }
    const box = game.getBoundingClientRect();
    Object.assign(layer.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    g.clearRect(0, 0, layer.width, layer.height);
    const ox = Math.round(view.focus.x * PPT - layer.width / 2), oy = Math.round(view.focus.z * PPT * SIN - layer.height / 2);
    const tall = CELL * PPT * SIN, wide = CELL * PPT;
    const dim = new Path2D(), black = new Path2D();
    for (let r = Math.floor(oy / tall); r * tall - oy < layer.height; r++) {
      const y = Math.round(r * tall) - oy, h = Math.round((r + 1) * tall) - oy - y;
      for (let c = Math.floor(ox / wide); c * wide - ox < layer.width; c++) {
        const i = r >= 0 && r < ROWS && c >= 0 && c < COLS ? r * COLS + c : -1;
        if (i >= 0 && visible[i]) continue;
        (i >= 0 && explored[i] ? dim : black).rect(c * wide - ox, y, wide, h);
      }
    }
    g.fillStyle = '#000';
    g.fill(black);
    g.fillStyle = stipple;
    g.fill(dim);
  }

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
    look, cover, coverMap, hide, reset,
    stands: (things) => { tall = things; },
    seen: (x, z) => !!explored[at(x, z)],
    sees: (x, z) => !!visible[at(x, z)],
  };
})();
