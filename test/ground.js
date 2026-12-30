// The ground of a battlefield, made from a small set of tiles and laid on whole
// pixels as palette numbers. Each place says what it lays (`kinds.js`).
//
// Tiles lie half a square off the map's, so each one's corners are the middles
// of four squares. A tile is picked by what is at its corners, which lets any
// ground meet any other with no seam. Layers, bottom up: grass in three shades,
// dark patches, mud, dirt and water. Small stamps go on top: tufts, pebbles,
// grass spilling over road edges, reeds, ruts and what lies about.
(function (root) {
  const PPT = 32, SIN = Math.sin(0.9), COS = Math.cos(0.9); // screen pixels to a tile, tipped as the camera is
  const TH = 26; // the height of a tile on screen
  const TEXELS = 16; // detail across a tile, coarse so that the ground stays gritty
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const LIGHT = [0.928, 0.897, 0.876]; // the sun and sky on flat ground

  const smooth = (t) => t * t * (3 - 2 * t);
  const step = (a, b, v) => smooth(Math.min(1, Math.max(0, (v - a) / (b - a))));
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgb = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255];
  const hash = (x, y, z = 0) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const sequence = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const value = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
    const a = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * fx;
    const b = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * fx;
    return a + (b - a) * fy;
  };
  const fbm = (x, y) => value(x, y) * 0.57 + value(x * 2.1, y * 2.1) * 0.29 + value(x * 4.3, y * 4.3) * 0.14;

  // Speckle, different all over each variant so that no grid shows. It is fine
  // enough that tiles need not agree at their edges.
  const speck = (u, v, cells, seed, variant) => value(u * cells + seed * 13 + variant * 29, v * cells + variant * 17);
  // Noise for the shapes, which repeats every tile and is the same along a
  // tile's edges for every variant, so that any two tiles join.
  function tiled(u, v, cells, seed, variant) {
    const x = u * cells, y = v * cells, ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy);
    const at = (i, j) => {
      i %= cells;
      j %= cells;
      return hash(i + seed * 13, j + seed * 7, i && j ? variant : 0);
    };
    const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return a + (b - a) * fy;
  }
  const taper = (t) => Math.max(0, Math.min(1, 4 * t, 4 * (1 - t)));

  // Turns a colour into a palette number as sprites are, with ordered dithering.
  const dithered = (ink, [r, g, b], px, py) => {
    const t = (BAYER[(py & 3) * 4 + (px & 3)] / 16 - 0.47) * 14;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const tone = (v) => Math.max(0, Math.min(255, Math.round(l + (v - l) * 0.85 + t)));
    return ink(tone(r), tone(g), tone(b));
  };

  // One tile of a layer. `corners` are the values at its north-west, north-east,
  // south-west and south-east corners. A pixel of 0 lets the layers below show.
  function tile(look, ink, layer, corners, variant) {
    const made = new Uint8Array(PPT * TH);
    const [nw, ne, sw, se] = corners;
    const weight = (u, v) => (nw * (1 - u) + ne * u) * (1 - v) + (sw * (1 - u) + se * u) * v;
    for (let py = 0; py < TH; py++) {
      for (let px = 0; px < PPT; px++) {
        const u = (Math.floor(((px + 0.5) / PPT) * TEXELS) + 0.5) / TEXELS;
        const v = Math.min(0.999, (Math.floor(((py + 0.5) / (PPT * SIN)) * TEXELS) + 0.5) / TEXELS);
        const grain = speck(u, v, 12, 1, variant), fine = hash(px, py, variant + 3);
        // Edges wobble, and fray where one ground meets another.
        const fray = layer !== 'grass' ? (speck(u, v, 9, 41, variant) - 0.5) * 0.28 : 0;
        const wu = u + taper(u) * ((tiled(u, v, 3, 2, variant + 1) - 0.5) * 0.9 + fray);
        const wv = v + taper(v) * ((tiled(u, v, 3, 5, variant + 1) - 0.5) * 0.9 + fray);
        // Random stipple, for a regular one shows as a checker on the grass.
        const t = hash(px + 71, py + 29, variant + 11);
        let colour = null, shade = 0.76 + grain * 0.34 + (fine - 0.5) * 0.5;
        if (layer === 'grass') {
          const level = weight(wu, wv) / 2, [low, middle, high] = look.shades;
          colour = level < 0.5 ? mix(low, middle, level * 2) : mix(middle, high, level * 2 - 1);
        } else if (layer === 'dark') {
          if (step(0.25, 0.75, weight(wu, wv)) * 0.75 > t) colour = look.dark;
        } else if (layer === 'mud') {
          if (step(0.25, 0.75, weight(wu, wv)) * 0.85 > t) colour = [72, 60, 44];
        } else if (layer === 'dirt') {
          if (step(0.3, 0.62, weight(wu, wv) + (grain - 0.5) * 0.35) > t) {
            colour = mix([72, 58, 43], [98, 82, 60], speck(u, v, 4, 9, variant));
            if (speck(u, v, 6, 11, variant) > 0.72) colour = mix(colour, [50, 42, 32], 0.7);
            const gravel = step(0.56, 0.7, speck(u, v, 3, 17, variant)) * step(0.42, 0.6, speck(u, v, 10, 19, variant));
            colour = mix(colour, [118, 110, 94], gravel * (look.ruts ? 0.45 : 0.25));
          }
        } else {
          const water = weight(u + (wu - u) * 0.6, v + (wv - v) * 0.6);
          if (step(0.24, 0.45, water) > t) {
            const depth = step(0.47, 0.54, water);
            colour = mix([50, 41, 29], mix([40, 68, 76], [18, 36, 58], step(0.55, 0.95, water)), depth);
            if (water > 0.49 && water < 0.56 && speck(u, v, 5, 23, variant) > 0.6) colour = mix(colour, [92, 104, 98], 0.5);
            if (depth) shade = 0.76 + grain * 0.34 + (fine - 0.5) * 0.14;
          }
        }
        if (colour) made[py * PPT + px] = dithered(ink, colour.map((c, k) => c * shade * LIGHT[k]), px, py);
      }
    }
    return made;
  }

  // Tufts, pebbles and the rest, as stamps of [dx, dy, palette number].
  function stamps(look, ink) {
    const ground = (colour) => dithered(ink, colour.map((c, k) => c * LIGHT[k]), 1, 1);
    const rnd = sequence(977);
    const line = (dots, x0, y0, x1, y1, colour) => {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
      for (let k = 0; k <= n; k++) {
        const x = Math.round(x0 + ((x1 - x0) * k) / n), y = Math.round(y0 + ((y1 - y0) * k) / n);
        dots.set(`${x},${y}`, [x, y, ground(colour(k / n))]);
      }
    };
    const dot = (dots, x, y, colour) => dots.set(`${x},${y}`, [x, y, ground(colour)]);
    const several = (count, build) => Array.from({ length: count }, () => {
      const dots = new Map();
      build(dots);
      return [...dots.values()];
    });
    const shaded = (colour) => (f) => colour.map((c) => c * (0.75 + 0.45 * f));
    const green = () => look.fringe[Math.floor(rnd() * look.fringe.length)];
    const pebble = (colour) => [[-1, 0, ground(colour)], [0, 0, ground(colour)],
      [0, -1, ground(colour.map((c) => c * 1.1))], [1, 0, ground(colour.map((c) => c * 0.7))],
      [0, 1, ground(colour.map((c) => c * 0.55))]];
    const size = look.stripes ? 0.7 : 1; // a mown lawn is short
    return {
      tufts: several(12, (dots) => {
        const base = rgb(look.tufts[Math.floor(rnd() * look.tufts.length)]), k = size * (0.6 + rnd() * 0.8), turn = rnd() * 6.3;
        for (let b = 0; b < 7; b++) {
          const a = turn + (b / 7) * Math.PI * 2, r = (0.02 + rnd() * 0.05) * k, h = (0.07 + rnd() * 0.08) * k, lean = 0.07 * k;
          const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r, x1 = x0 + Math.cos(a) * lean, z1 = z0 + Math.sin(a) * lean;
          for (let n = 0; n <= 4; n++) {
            const f = n / 4;
            dot(dots, Math.round((x0 + (x1 - x0) * f) * PPT), Math.round((z0 + (z1 - z0) * f) * PPT * SIN - h * f * PPT * COS),
              base.map((c) => c * (0.8 + 0.3 * f)));
          }
        }
      }),
      pebbles: [[92, 84, 72], [69, 64, 54], [108, 102, 90]].map(pebble),
      daisies: [[140, 138, 120], [140, 138, 120], [148, 116, 44]].map(pebble),
      // A broad, low tuft, to break up a straight edge.
      fringe: several(16, (dots) => {
        const base = green();
        for (let b = 0; b < 11; b++) {
          const x = Math.round((rnd() - 0.5) * 14), y = Math.round((rnd() - 0.5) * 6);
          line(dots, x, y, x + Math.round((rnd() - 0.5) * 6), y - 2 - Math.round(rnd() * 5), shaded(base));
        }
      }),
      reeds: several(8, (dots) => {
        for (let b = 0; b < 5; b++) {
          const x = Math.round((rnd() - 0.5) * 10), y = Math.round((rnd() - 0.5) * 4), h = 7 + Math.round(rnd() * 7);
          const tip = x + Math.round((rnd() - 0.5) * 4);
          line(dots, x, y, tip, y - h, shaded([58, 74, 44]));
          if (rnd() < 0.35) line(dots, tip, y - h, tip, y - h - 2, () => [84, 56, 34]); // a cattail's head
        }
      }),
      clover: several(8, (dots) => {
        for (let k = 0; k < 7; k++) {
          const x = Math.round((rnd() - 0.5) * 12), y = Math.round((rnd() - 0.5) * 8), leaf = rnd() < 0.5 ? [44, 72, 40] : [52, 80, 44];
          for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0]]) dot(dots, x + dx, y + dy, leaf.map((c) => c * (dy ? 0.8 : 1.1)));
        }
      }),
      flowers: several(6, (dots) => {
        const petal = rnd() < 0.5 ? [128, 128, 112] : [122, 102, 40];
        for (let k = 0; k < 3; k++) {
          const x = Math.round((rnd() - 0.5) * 14), y = Math.round((rnd() - 0.5) * 9);
          line(dots, x, y + 3, x, y + 1, () => [40, 58, 30]);
          for (const [dx, dy] of [[0, 0], [1, 0], [0, -1]]) dot(dots, x + dx, y + dy, petal);
        }
      }),
      twigs: several(8, (dots) => {
        const a = rnd() * Math.PI * 2, len = 6 + rnd() * 7;
        const x1 = Math.cos(a) * len, y1 = Math.sin(a) * len * 0.7;
        line(dots, 0, 0, x1, y1, () => [78, 60, 40]);
        line(dots, x1 / 2, y1 / 2, x1 / 2 + Math.cos(a + 0.9) * 4, y1 / 2 + Math.sin(a + 0.9) * 3, () => [70, 54, 36]);
      }),
      // Needles and fallen leaves under trees.
      litter: several(10, (dots) => {
        for (let k = 0; k < 11; k++) {
          const x = Math.round((rnd() - 0.5) * 18), y = Math.round((rnd() - 0.5) * 12);
          const c = [[84, 58, 34], [66, 48, 30], [96, 76, 40], [44, 56, 30]][Math.floor(rnd() * 4)];
          line(dots, x, y, x + (rnd() < 0.5 ? 2 : -2), y + (rnd() < 0.5 ? 1 : 0), () => c);
        }
      }),
      // Loose gravel spilt on a road.
      gravel: several(10, (dots) => {
        for (let k = 0; k < 7; k++) {
          const x = Math.round((rnd() - 0.5) * 20), y = Math.round((rnd() - 0.5) * 12);
          const c = [[140, 128, 108], [120, 112, 98], [132, 116, 90]][Math.floor(rnd() * 3)];
          dot(dots, x, y, c);
          dot(dots, x, y + 1, c.map((v) => v * 0.45));
          if (rnd() < 0.5) dot(dots, x + 1, y, c.map((v) => v * 0.8));
        }
      }),
      // Short lengths of rut, one to each of eight headings.
      ruts: Array.from({ length: 8 }, (_, k) => {
        const a = (k * Math.PI) / 8, dx = Math.cos(a), dy = Math.sin(a) * SIN, dots = new Map();
        for (let t = -11; t <= 11; t++) {
          for (let w = -3; w <= 3; w++) {
            const x = Math.round(dx * t - Math.sin(a) * w), y = Math.round(dy * t + Math.cos(a) * w * SIN);
            if (hash(x, y, k) < (Math.abs(w) < 2 ? 0.55 : 0.2)) dot(dots, x, y, w === 3 || w === -3 ? [100, 84, 62] : [58, 45, 33]);
          }
        }
        return [...dots.values()];
      }),
    };
  }

  // A yard's sandbox, patio and pool, which have hard edges: the colour at (x, z)
  // and how much it is shaded, or null on open ground.
  function paved(yard, x, z) {
    const inRect = (r) => r && x >= r.x && z >= r.z && x < r.x + r.w && z < r.z + r.d;
    if (inRect(yard.sandbox)) {
      // Damp, raked sand, kept darker than a tan man so that he shows on it.
      const ripple = Math.sin((x * 3 + fbm(x, z) * 5) * 2.2);
      return [ripple > 0.5 ? [120, 102, 70] : [106, 90, 62], 0.84 + value(x * 19, z * 19) * 0.3];
    }
    if (inRect(yard.patio)) {
      // Square flags, each a shade of its own, laid with offset joints.
      const row = Math.floor((z - yard.patio.z) / 1.5), at = x - yard.patio.x + (row % 2) * 0.75;
      const grout = at % 1.5 < 0.07 || (z - yard.patio.z) % 1.5 < 0.09;
      const tone = hash(Math.floor(at / 1.5) + 3, row + 7);
      return [grout ? [52, 48, 40] : [94 + tone * 16, 92 + tone * 13, 82 + tone * 8], 0.86 + value(x * 11, z * 11) * 0.26];
    }
    const { pool } = yard;
    const out = pool ? Math.hypot((x - pool.x) / pool.rx, (z - pool.z) / pool.rz) : 2;
    if (out >= 1) return null;
    // A plastic pool: flat blue floor, deeper toward the middle, with glints.
    const glint = Math.abs(value(x * 2.4, z * 2.4) - 0.5) < 0.04;
    const water = out > 0.78 ? [74, 118, 142] : [52, 96, 128];
    return [glint ? [128, 166, 176] : water, 0.96 + value(x * 6, z * 6) * 0.08];
  }

  // The picture of the ground over `area` (game pixels of the whole field).
  // `theme` names the place, `yard` is what is laid out in one (`Yard.layout`),
  // `props` the scenery whose litter lies about, and `ink(r, g, b)` gives the
  // palette number for a colour. `daisies: false` leaves out the lawn's.
  function paint(terrain, { theme = 'field', yard = null, props = null, area, ink, daisies = true }) {
    const { W, H, GRASS, DIRT, WATER, BRIDGE } = root.Sim;
    const look = root.Kinds.SETTINGS[theme].ground;
    const picture = new Uint8Array(area.w * area.h);
    const cell = (x, z) => {
      const t = terrain[Math.min(H - 1, Math.max(0, z)) * W + Math.min(W - 1, Math.max(0, x))];
      return t === BRIDGE ? WATER : t; // bridges are laid over the stream
    };
    const put = (px, py, colour) => {
      if (colour && px >= area.x && py >= area.y && px < area.x + area.w && py < area.y + area.h) {
        picture[(py - area.y) * area.w + px - area.x] = colour;
      }
    };
    const stamp = (list, x, z, k) => {
      const px = Math.round(x * PPT), py = Math.round(z * PPT * SIN);
      for (const [dx, dy, colour] of list[Math.floor(k * list.length)]) put(px + dx, py + dy, colour);
    };
    const bx = Math.floor(area.x / PPT), bz = Math.round(area.y / (PPT * SIN));
    const ex = bx + Math.ceil(area.w / PPT), ez = bz + Math.round(area.h / (PPT * SIN));

    // What a square is like, taken at its middle.
    const shade = (x, z) => {
      const p = step(0.35, 0.68, fbm((x + 0.5) * 0.33, (z + 0.5) * 0.33));
      const stripe = look.stripes && Math.floor(x / 2) % 2 ? 1 : 0;
      return Math.min(2, Math.round(p * (look.stripes ? 1 : 2)) + stripe);
    };
    const layers = [
      ['dark', (x, z) => +(fbm((x + 0.5) * 0.8 + 31, (z + 0.5) * 0.8) > 0.62)],
      ['mud', (x, z) => +(!!look.mud && fbm((x + 0.5) * 0.45 + 57, (z + 0.5) * 0.45 + 11) > 0.66)],
      ['dirt', (x, z) => +(cell(x, z) === DIRT)],
      ['water', (x, z) => +(!!look.stream && cell(x, z) === WATER)],
    ];
    const tiles = new Map();
    const tileOf = (layer, corners, variant) => {
      const key = `${layer}/${corners.join('')}/${variant}`;
      let made = tiles.get(key);
      if (!made) tiles.set(key, made = tile(look, ink, layer, corners, variant));
      return made;
    };
    const blit = (made, left, top, height) => {
      for (let j = 0; j < height; j++) {
        for (let i = 0; i < PPT; i++) put(left + i, top + j, made[j * PPT + i]);
      }
    };
    for (let j = bz; j <= ez; j++) {
      const top = Math.round((j - 0.5) * PPT * SIN), height = Math.round((j + 0.5) * PPT * SIN) - top;
      for (let i = bx; i <= ex; i++) {
        const left = i * PPT - PPT / 2;
        const around = (of) => [of(i - 1, j - 1), of(i, j - 1), of(i - 1, j), of(i, j)];
        const pick = (n, k) => Math.floor(hash(i, j, k) * n); // the same map looks the same each time
        blit(tileOf('grass', around(shade), pick(4, 1)), left, top, height);
        layers.forEach(([layer, at], k) => {
          const corners = around(at);
          if (corners.some(Boolean)) blit(tileOf(layer, corners, pick(8, k + 2)), left, top, height);
        });
      }
    }

    // Tufts, pebbles and daisies, strewn as thickly on any size of map. A road
    // grows less than its map does, so what lies on dirt goes by its tiles.
    const bits = stamps(look, ink), rnd = sequence(4243);
    const spread = (W * H) / (44 * 32), road = terrain.reduce((n, t) => n + (t === DIRT), 0);
    const scatter = (list, count, kind) => {
      for (let n = 0, tries = 0; n < count && tries < count * 40; tries++) {
        const x = rnd() * W, z = rnd() * H;
        if (terrain[Math.floor(z) * W + Math.floor(x)] !== kind) continue;
        n++;
        stamp(list, x, z, rnd());
      }
    };
    scatter(bits.tufts, Math.round((look.stripes ? 4200 : 3200) * spread), GRASS);
    if (look.daisies && daisies) scatter(bits.daisies, Math.round(110 * spread), GRASS);
    scatter(bits.pebbles, Math.round(((look.ruts ? 800 : 500) * road) / 120), DIRT);

    const dirt = (x, z) => cell(x, z) === DIRT;
    // Wheel ruts: from the dirt round each square, which way the road runs and
    // where its middle is, then a length of rut to either side.
    for (let z = bz; look.ruts && z < ez; z++) {
      for (let x = bx; x < ex; x++) {
        if (!dirt(x, z)) continue;
        let n = 0, mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
        for (let j = -3; j <= 3; j++) {
          for (let i = -3; i <= 3; i++) {
            if (i * i + j * j > 10 || !dirt(x + i, z + j)) continue;
            n++; mx += i; mz += j; xx += i * i; zz += j * j; xz += i * j;
          }
        }
        if (n < 8) continue;
        mx /= n; mz /= n;
        const a = 0.5 * Math.atan2(2 * (xz / n - mx * mz), xx / n - mx * mx - (zz / n - mz * mz));
        const ux = Math.cos(a), uz = Math.sin(a);
        // Only the squares along the middle lay them, so they stay two lines.
        const off = -(mx * -uz + mz * ux);
        if (Math.abs(off) > 0.5) continue;
        const heading = ((Math.round((a / Math.PI) * 8) % 8) + 8) % 8;
        for (const side of [-0.45, 0.45]) stamp([bits.ruts[heading]], x + 0.5 - uz * (side - off), z + 0.5 + ux * (side - off), 0);
      }
    }

    for (let z = bz; z < ez; z++) {
      for (let x = bx; x < ex; x++) {
        const here = cell(x, z);
        // Along an edge between grass and road or water.
        for (const [dx, dz] of [[1, 0], [0, 1]]) {
          const there = cell(x + dx, z + dz);
          if (here === there || (here !== GRASS && there !== GRASS)) continue;
          const other = here === GRASS ? there : here;
          if (other !== DIRT && (other !== WATER || !look.stream)) continue;
          const count = other === DIRT ? 3 : 2;
          // Grass spills onto the road; reeds stand just in the water.
          const inward = (here === GRASS ? 0.1 : -0.1) * (other === DIRT ? 1 : -1);
          for (let k = 0; k < count; k++) {
            const along = (k + hash(x, z, k + 7)) / count, out = inward + (hash(x, z, k + 11) - 0.5) * 0.3;
            const sx = dx ? x + 1 + out : x + along, sz = dx ? z + along : z + 1 + out;
            if (other === DIRT) {
              if (hash(x, z, k + 13) < 0.85) stamp(bits.fringe, sx, sz, hash(x, z, k + 17));
            } else if (hash(x, z, k + 19) < 0.3) stamp(bits.reeds, sx, sz, hash(x, z, k + 23));
          }
        }
        if (here === DIRT && hash(x, z, 47) < 0.6) stamp(bits.gravel, x + hash(x, z, 53), z + hash(x, z, 59), hash(x, z, 61));
        if (here !== GRASS) continue;
        const r = hash(x, z, 31), at = [x + hash(x, z, 37), z + hash(x, z, 41), hash(x, z, 43)];
        if (r < (look.leaves ? 0.025 : 0.04)) stamp(bits.clover, ...at);
        else if (look.leaves) {
          if (r < 0.031) stamp(bits.litter, ...at);
        } else if (r < 0.052) stamp(bits.flowers, ...at);
        else if (r < 0.058) stamp(bits.twigs, ...at);
      }
    }

    for (let i = 0; props && i < props.length; i++) {
      if (props[i] !== 'tree') continue;
      for (let k = 0; k < 4; k++) {
        const a = hash(i, k, 5) * Math.PI * 2, d = 0.3 + hash(i, k, 9) * 0.8;
        stamp(bits.litter, (i % W) + 0.5 + Math.cos(a) * d, Math.floor(i / W) + 0.5 + Math.sin(a) * d, hash(i, k, 13));
      }
    }

    if (yard && (yard.sandbox || yard.patio || yard.pool)) {
      for (let y = area.y; y < area.y + area.h; y++) {
        for (let x = area.x; x < area.x + area.w; x++) {
          const flat = paved(yard, (Math.floor((x / PPT) * TEXELS) + 0.5) / TEXELS, (Math.floor((y / (PPT * SIN)) * TEXELS) + 0.5) / TEXELS);
          if (flat) put(x, y, dithered(ink, flat[0].map((c, k) => c * flat[1] * LIGHT[k]), x, y));
        }
      }
    }
    return picture;
  }

  root.Ground = { paint };
})(typeof window !== 'undefined' ? window : globalThis);
