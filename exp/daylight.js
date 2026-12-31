// The light of the time of day, by the player's clock: where the sun is (the art
// is drawn ahead for each), how the picture is tinted, soft shadows, morning
// mist, fireflies, a lantern by night, light from blasts and glints on water.
// All by lookup tables, stipple and palette changes on whole pixels.
(function (root) {
  const PPT = 32, SIN = Math.sin(0.9);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // Where the light on things comes from: x east, y up, z south. Night keeps the
  // sun the game was first drawn with.
  const SUNS = { morning: [15, 14, 10], noon: [-4, 26, 7], evening: [-17, 14, 10], night: [-15, 20, 13] };
  // The title logo's hours, with night from nine.
  const timeAt = (hour) => (hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'noon'
    : hour >= 18 && hour < 21 ? 'evening' : 'night');
  // `?time=night` and so on shows a time other than the clock's. Pages that do
  // not name the art for each time (the study pages) keep the night's sun.
  const tag = root.document?.currentScript, game = !!tag?.dataset.nightSrc;
  const asked = /[?&]time=(\w+)/.exec(root.location?.search || '')?.[1];
  const time = SUNS[asked] ? asked : game ? timeAt(new Date().getHours()) : 'night';

  // The game's page names the art drawn for each time on this script's tag, and
  // the one wanted is loaded here, before anything after it runs.
  if (game) root.document.write(`<script src="${tag.dataset[`${time}Src`]}"></script>`);

  // How each time tints the picture, and how deep its shadows go. `toys` tints
  // the plastic instead, so that men and vehicles stand out in the dark.
  const LIGHTS = {
    morning: { tint: ([r, g, b]) => [r * 0.92 + 22, g * 0.93 + 17, b * 0.98 + 22], depth: 3 },
    noon: { tint: ([r, g, b]) => [r * 1.1 + 5, g * 1.1 + 5, b * 1.04 + 2], depth: 3 },
    evening: { tint: ([r, g, b]) => [r * 1.12 + 10, g * 0.94 + 3, b * 0.74], depth: 3 },
    night: {
      tint: ([r, g, b]) => [r * 0.48 + 4, g * 0.6 + 8, b * 0.86 + 24],
      toys: ([r, g, b]) => [r * 0.85 + 6, g * 0.88 + 8, b * 0.98 + 18], // pale moonlight
      depth: 2,
    },
  };
  const hash = (a, b) => {
    const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const clock = () => (root.performance ? root.performance.now() : Date.now()) / 1000;

  // Drifting mist, 512 pixels square and seamless: 0, 1 (thin) or 2.
  function mistField() {
    const value = (x, y, nx, ny, seed) => {
      const gx = (x / 512) * nx, gy = (y / 512) * ny, ix = Math.floor(gx), iy = Math.floor(gy);
      const smooth = (t) => t * t * (3 - 2 * t), fx = smooth(gx - ix), fy = smooth(gy - iy);
      const at = (i, j) => hash((i % nx) + seed * 31, (j % ny) + 17);
      const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
      const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
      return a + (b - a) * fy;
    };
    const field = new Uint8Array(512 * 512);
    for (let y = 0; y < 512; y++) {
      for (let x = 0; x < 512; x++) {
        const d = (value(x, y, 4, 9, 3) * 0.7 + value(x, y, 11, 21, 4) * 0.3 - 0.52) / 0.2;
        field[y * 512 + x] = d > 0.7 + hash(x, y) * 0.6 ? 2 : d > hash(x + 1, y) ? 1 : 0;
      }
    }
    return field;
  }

  // `colours` is the palette as screen words (`View.SCREEN`), and `ink(hex)` the
  // palette number nearest a colour.
  function create(colours, ink, when = time) {
    const rgb = Array.from(colours, (c) => [c & 255, (c >> 8) & 255, (c >> 16) & 255]);
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    // A table from each palette number to the one nearest what `change` makes of it.
    const table = (change) => Uint8Array.from(rgb, (c, i) => {
      if (!i) return 0;
      const [r, g, b] = change(c).map(clamp);
      return ink((r << 16) | (g << 8) | b);
    });
    const words = (change) => Uint32Array.from(rgb, (c) => {
      const [r, g, b] = change(c).map(clamp);
      return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
    });
    const { tint, toys, depth } = LIGHTS[when], night = when === 'night', morning = when === 'morning';
    const lit = words(tint);
    // By night, three lights side by side: the ground's, the toys' and the
    // lantern's, which shows things' own colours.
    const lights = night && Uint32Array.from([...lit, ...words(toys),
      ...words(([r, g, b]) => [r * 1.02 + 8, g * 0.96 + 5, b * 0.8])]);
    const warm = !night && table(([r, g, b]) => [r * 1.25 + 22, g * 1.15 + 12, b * 1.02]);
    const shades = [null, ...[0.8, 0.66, 0.53].map((k) => table((c) => c.map((v) => v * k)))];
    const shadows = shades.map((_, k) => shades[Math.min(k, depth)]);
    const mist = morning && mistField();
    const haze = morning && [null, ...[0.1, 0.2].map((k) => table((c) => c.map((v, i) => v * (1 - k) + [178, 188, 190][i] * k)))];
    const blue = Uint8Array.from(rgb, ([r, , b]) => (b > r + 8 && b < 140 ? 1 : 0));
    const glint = [ink(0x4a6e80), ink(0x86a4ac)];

    // A shadow spread two pixels into three depths, made once for each picture.
    const softened = new WeakMap();
    function soften(layer) {
      let made = softened.get(layer);
      if (made) return made;
      const R = 2, w = layer.w + 2 * R, h = layer.h + 2 * R, pix = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let sum = 0;
          for (let j = Math.max(0, y - 2 * R); j <= y && j < layer.h; j++) {
            for (let i = Math.max(0, x - 2 * R); i <= x && i < layer.w; i++) if (layer.pix[j * layer.w + i]) sum++;
          }
          pix[y * w + x] = Math.max(0, Math.min(3, Math.ceil((sum / (2 * R + 1) ** 2) * 3.6 - 0.35)));
        }
      }
      softened.set(layer, made = { pix, w, h, x: layer.x - R, y: layer.y - R });
      return made;
    }

    // Blasts and shots, for the light they throw.
    let blasts = [], shots = [];
    function hear(e) {
      if (e.type === 'boom') blasts.push({ x: e.x, z: e.z, t: clock() });
      if (e.type === 'shot' && night) shots.push({ x: e.x, z: e.z, t: clock() });
    }

    // The tiles on a screen of `w` by `h` whose corner is at (cx, cy).
    function* tiles(w, h, cx, cy) {
      const x1 = Math.ceil((cx + w) / PPT), z1 = Math.ceil((cy + h) / (PPT * SIN));
      for (let z = Math.floor(cy / (PPT * SIN)) - 1; z <= z1; z++) {
        for (let x = Math.floor(cx / PPT); x <= x1; x++) yield [x, z];
      }
    }

    // Glints that drift slowly downstream and fade, drawn over the ground.
    function water(screen, w, h, cx, cy, terrain) {
      const { W, WATER } = root.Sim, t = clock();
      for (const [x, z] of tiles(w, h, cx, cy)) {
        if (terrain[z * W + x] !== WATER) continue;
        for (let k = 0; k < 4; k++) {
          const beat = (t * 0.45 + hash(x * 7 + k, z)) % 1;
          if (beat > 0.55) continue;
          const px = Math.round((x + 0.15 + hash(x + k, z * 3) * 0.7) * PPT) - cx;
          const py = Math.round((z + hash(x * 3, z + k) + beat * 0.35) * PPT * SIN) - cy;
          if (py < 0 || py >= h) continue;
          const long = beat < 0.2 || beat > 0.45 ? 2 : 5, colour = glint[long > 2 ? 1 : 0];
          for (let i = 0; i < long; i++) {
            const at = py * w + px + i;
            if (px + i >= 0 && px + i < w && blue[screen[at]]) screen[at] = colour;
          }
        }
      }
    }

    // Calls paint for the pixels of a pool of light on the ground, fading out in
    // an ordered dither so that no rings show.
    function pool(w, h, px, py, radius, paint) {
      for (let y = Math.max(0, Math.round(py - radius * SIN)); y < Math.min(h, py + radius * SIN); y++) {
        for (let x = Math.max(0, Math.round(px - radius)); x < Math.min(w, px + radius); x++) {
          const d = Math.hypot(x - px, (y - py) / SIN) / radius;
          if ((1 - d) * 1.8 > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16) paint(y * w + x);
        }
      }
    }

    function fireflies(rgba, w, h, cx, cy, fogged) {
      const t = clock(), bright = 0xff90f8f0 >>> 0, glow = 0xff309a86 >>> 0;
      // Night has more of them than evening, but they wander less.
      const [many, pace, reach] = night ? [0.52, 0.7, 0.8] : [0.28, 1, 1];
      for (const [x, z] of tiles(w, h, cx, cy)) {
        if (x % 3 || z % 3 || hash(x, z + 9) > many) continue;
        const phase = hash(x, z) * 40;
        if (Math.sin(t * 1.9 + phase) < 0.1) continue;
        const px = Math.round((x + 1.5 + Math.sin(t * 0.5 * pace + phase) * 1.4 * reach) * PPT) - cx;
        const py = Math.round((z + 1.5 + Math.cos(t * 0.37 * pace + phase * 2) * 1.1 * reach) * PPT * SIN) - cy;
        if (px < 2 || py < 2 || px >= w - 2 || py >= h - 2 || fogged?.[py * w + px]) continue;
        const at = py * w + px;
        rgba[at] = rgba[at + 1] = bright;
        rgba[at - 1] = rgba[at + 2] = rgba[at - w] = rgba[at + w + 1] = glow;
      }
    }

    // Puts the finished screen up in this time's light. `leader` is where he
    // stands, in pixels of the field, for his lantern. `which` holds 1 for each
    // screen pixel that is a toy and 0 for the rest, and is used up. No mist or
    // firefly is drawn over a pixel set in `fogged`, if given.
    function present(screen, rgba, w, h, cx, cy, leader, which, fogged) {
      const t = clock();
      blasts = blasts.filter((b) => t - b.t < 0.3);
      shots = shots.filter((s) => t - s.t < 0.1);
      const spot = (b) => [Math.round(b.x * PPT) - cx, Math.round(b.z * PPT * SIN) - cy];
      if (mist) {
        const ox = cx - Math.floor(t * 6), oy = cy - Math.floor(t);
        for (let y = 0; y < h; y++) {
          const row = ((y + oy) & 511) << 9;
          for (let x = 0, i = y * w; x < w; x++, i++) {
            const m = mist[row | ((x + ox) & 511)];
            if (m && !fogged?.[i]) screen[i] = haze[m][screen[i]];
          }
        }
      }
      if (warm) {
        for (const b of blasts) pool(w, h, ...spot(b), 85 * (1 - (t - b.t)), (i) => { screen[i] = warm[screen[i]]; });
      }
      if (lights) { // the lantern and flashes of fire take over from the rest
        const light = (px, py, radius) => pool(w, h, px, py, radius, (i) => { which[i] = 2; });
        if (leader) light(leader.x - cx, leader.y - cy - 10, 120);
        for (const s of shots) light(...spot(s), 55);
        for (const b of blasts) light(...spot(b), 150 * (1 - (t - b.t)));
        for (let i = 0; i < screen.length; i++) rgba[i] = lights[(which[i] << 8) | screen[i]];
      } else {
        for (let i = 0; i < screen.length; i++) rgba[i] = lit[screen[i]];
      }
      if (night || when === 'evening') fireflies(rgba, w, h, cx, cy, fogged);
    }

    return { time: when, shadows, soften, hear, water, present };
  }

  root.Daylight = { time, sun: SUNS[time], SUNS, timeAt, create };
})(typeof window !== 'undefined' ? window : globalThis);
