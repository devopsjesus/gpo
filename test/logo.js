// The title as box art for a nineties game: a moulded "Go play" arched over a
// chrome "Outside!" in a backyard, drawn once in hard pixels. The lettering and
// scenery are our own.
(function (root) {
  // Two arrangements of the one picture: wide, and tall for a phone held upright,
  // with bigger letters over a deeper lawn. Where things are that the letters
  // would hide: `hut` and `burning` are the houses' [across, foot], `blast` the
  // burst's, the last two across from the right; `suns` is the sun or moon at
  // each time, and a bird's x below nought is from the right.
  const LAYOUTS = {
    wide: {
      W: 472, H: 148, grow: 1, kite: [97, 23], hut: [49, 99], burning: [39, 99], blast: [41, 48],
      suns: { morning: [94, 42], afternoon: [242, 62], sunset: [94, 22] }, birds: [[79, 12], [85, 25], [-84, 14]],
    },
    tall: {
      W: 374, H: 224, grow: 1.2, kite: [30, 58], hut: [49, 188], burning: [36, 194], blast: [38, 162],
      suns: { morning: [28, 70], afternoon: [193, 62], sunset: [28, 56] }, birds: [[30, 48], [38, 60], [-26, 40]],
    },
  };
  // The arrangement being drawn, and how much deeper than the wide one it is.
  let lay = LAYOUTS.wide, W = lay.W, H = lay.H, DY = 0;
  const BOWL = 3.4, TURN = 1.2; // corner sizes, in grid units

  // Letters on a grid 14 units tall: width, then outlines and their holes. A
  // third number on a corner sets how far it is rounded or cut off.
  const GLYPHS = {
    G: [12, [[0, 0, BOWL], [12, 0, BOWL], [12, 4.4], [8.3, 4.4], [8.3, 3.3, TURN], [3.6, 3.3, TURN], [3.6, 10.7, TURN], [8.3, 10.7, TURN], [8.3, 9.4], [6, 9.4], [6, 6.4], [12, 6.4], [12, 14, BOWL], [0, 14, BOWL]]],
    O: [12, [[0, 0, BOWL], [12, 0, BOWL], [12, 14, BOWL], [0, 14, BOWL]], [[3.6, 3.2, TURN], [8.4, 3.2, TURN], [8.4, 10.8, TURN], [3.6, 10.8, TURN]]],
    P: [11, [[0, 0, TURN], [11, 0, BOWL], [11, 10, BOWL], [4, 10], [4, 14], [0, 14]], [[3.8, 3], [7.6, 3, TURN], [7.6, 7, TURN], [3.8, 7]]],
    L: [8.2, [[0, 0], [4.2, 0], [4.2, 10.4], [8.2, 10.4], [8.2, 14], [0, 14]]],
    A: [12, [[0, 14], [0, 0, BOWL], [12, 0, BOWL], [12, 14], [8.4, 14], [8.4, 10.8], [3.6, 10.8], [3.6, 14]], [[3.6, 3.2, TURN], [8.4, 3.2, TURN], [8.4, 7.4], [3.6, 7.4]]],
    Y: [12, [[0, 0], [4.3, 0], [6, 3.8], [7.7, 0], [12, 0], [12, 1.6], [8.1, 8.8], [8.1, 14], [3.9, 14], [3.9, 8.8], [0, 1.6]]],
    U: [12, [[0, 0], [3.9, 0], [3.9, 10.6, TURN], [8.1, 10.6, TURN], [8.1, 0], [12, 0], [12, 14, BOWL], [0, 14, BOWL]]],
    T: [11, [[0, 0], [11, 0], [11, 4], [7.6, 4], [7.6, 14], [3.4, 14], [3.4, 4], [0, 4]]],
    S: [11, [[0, 0, BOWL], [11, 0, BOWL], [11, 3.4], [4, 3.4], [4, 5.6], [11, 5.6, BOWL], [11, 14, BOWL], [0, 14, BOWL], [0, 10.6], [7, 10.6], [7, 8.4], [0, 8.4, BOWL]]],
    I: [4.3, [[0, 0], [4.3, 0], [4.3, 14], [0, 14]]],
    D: [12, [[0, 0], [12, 0, 4.6], [12, 14, 4.6], [0, 14]], [[3.8, 3.3], [8.4, 3.3, 1.8], [8.4, 10.7, 1.8], [3.8, 10.7]]],
    E: [9.5, [[0, 0], [9.5, 0], [9.5, 3.4], [4, 3.4], [4, 5.6], [8.7, 5.6], [8.7, 8.4], [4, 8.4], [4, 10.6], [9.5, 10.6], [9.5, 14], [0, 14]]],
    '!': [4.6, [[0, 0], [4.6, 0], [3.8, 9.4], [0.8, 9.4]], [[0.2, 10.8], [4.4, 10.8], [4.4, 14], [0.2, 14]]],
  };
  // Each line: unit width and height in pixels, top edge, gap and depth.
  const lines = (grow) => [
    { text: 'GO PLAY', sx: 3.1 * grow, sy: 3.1 * grow, top: 10, gap: 4, depth: 4, chamfer: false },
    { text: 'OUTSIDE!', sx: 3.35 * grow, sy: 4 * grow, top: Math.round(20.6 + 43.4 * grow), gap: 4, depth: 4, chamfer: true },
  ];
  const SLANT = 0.2; // one pixel along for every five up, so edges step evenly
  // Each pair set so that about the same space shows between them, whatever their
  // shapes.
  const KERNING = { GO: 1, PL: 1, AY: -3 };

  // "Go play" is moulded as the green army men are. The flat colours here colour
  // its sides, and its face too where there is no game to mould it.
  const PLASTIC = {
    bands: [[0, 0x70943a]], light: 0x9cc850, shade: 0x36501c, side: [0x3c581e, 0x1c2a0e],
  };
  const ROUND = 5; // how far in from the edge those letters are rounded
  // A lighter shade of the green men's plastic, so the title stands out.
  const LETTER_LIFT = [1.25, 1.34, 1.12];
  // Chrome: sky in the top half, ground below a hard, rippling horizon.
  const CHROME = {
    bands: [[0, 0x0e2470], [0.09, 0x1a3c94], [0.18, 0x285cba], [0.27, 0x4482da], [0.35, 0x74acf0], [0.43, 0xbce0fc], [0.48, 0xffffff],
      [0.53, 0x2c1406], [0.61, 0x5c2c08], [0.69, 0x944e0a], [0.77, 0xcc7e10], [0.84, 0xf2ae20], [0.91, 0xffda50], [0.96, 0xfff4ac]],
    horizon: 0.53, light: 0xffffff, shade: 0x3a1a04, side: [0x9a2414, 0x440a04],
  };
  const RED = {
    // Colour bands from the top of a letter (0) to its foot (1).
    bands: [[0, 0xffc8b4], [0.18, 0xff7c58], [0.42, 0xf23a1a], [0.68, 0xc41608], [0.9, 0x8a0a04]],
    light: 0xffe8e0, gloss: 0xffb8a0, shade: 0x560402, side: [0x9a2414, 0x440a04],
  };
  // What the exclamation point can be: reds, of which some have a horizon or a
  // shape of their own.
  const red = (look) => ({ ...RED, ...look });
  const BANGS = {
    red: { name: 'Red', note: 'Pink at the top to deep red at the foot.', look: RED },
    candy: {
      name: 'Candy gloss', note: 'Bright and wet looking, like a boiled sweet.', shine: true,
      look: red({
        bands: [[0, 0xff5a52], [0.12, 0xff322c], [0.36, 0xee1018], [0.6, 0xc80414], [0.72, 0xff3028], [0.86, 0xe00c18], [0.95, 0xb00010]],
        light: 0xffc0b8, gloss: 0xff8078, shade: 0x70000a,
      }),
    },
    gable: {
      name: 'Gable red', note: 'The flat toy plastic of the log houses\' gables.',
      look: red({ bands: [[0, 0xe8442a], [0.16, 0xd02a18], [0.8, 0xa81c0c]], light: 0xff8a6a, gloss: 0xf0603c }),
    },
    chrome: {
      name: 'Red chrome', note: 'The same hard horizon as "Outside!", in red.',
      look: red({
        bands: [[0, 0x6a040c], [0.14, 0x980a10], [0.27, 0xd01c18], [0.37, 0xf85040], [0.44, 0xffb4a4], [0.49, 0xffffff],
          [0.54, 0x3a0204], [0.65, 0x700608], [0.76, 0xac140c], [0.86, 0xe43420], [0.94, 0xff8a68]],
        horizon: 0.54, gloss: undefined,
      }),
    },
    fire: {
      name: 'Fire', note: 'Yellow to red, like the bazooka\'s flash.',
      look: red({ bands: [[0, 0xfffbc0], [0.12, 0xffe030], [0.3, 0xffa214], [0.48, 0xf8601a], [0.66, 0xe0281a], [0.84, 0xb01008]], light: 0xffffe0, gloss: 0xfff6a0 }),
    },
    round: {
      name: 'Round moulded', note: 'Soft corners and a round dot, like "Go Play".', look: RED, round: true,
      glyph: [4.8, [[0, 0, 2.2], [4.8, 0, 2.2], [3.8, 9.4, 1.4], [1, 9.4, 1.4]], [[0.1, 10.4, 2], [4.7, 10.4, 2], [4.7, 14, 2], [0.1, 14, 2]]],
    },
  };
  const DEFAULT_BANG = 'candy';
  const INK = 0x0c0806;

  const hash = (x, y) => ((Math.imul(Math.imul(x, 374761393) ^ Math.imul(y + 11, 668265263), 1274126177) >>> 8) & 1023) / 1024;
  function blotch(x, y, size) {
    const gx = Math.floor(x / size), gy = Math.floor(y / size), fx = x / size - gx, fy = y / size - gy;
    const along = (row) => hash(gx, row) * (1 - fx) + hash(gx + 1, row) * fx;
    return along(gy) * (1 - fy) + along(gy + 1) * fy;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // A step of a colour ramp at v (0 to 1), dithered between neighbouring steps.
  function ramp(steps, v, x, y) {
    const f = Math.max(0, Math.min(1, v)) * (steps.length - 1), i = Math.floor(f);
    return steps[Math.min(steps.length - 1, i + (f - i > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? 1 : 0))];
  }
  const within = (x, y, circles) => circles.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r);

  // ---------- the backyard ----------
  // The same yard at three times of day.
  const TIMES = {
    morning: {
      sky: [0x4c6cc0, 0x7e9ce0, 0xb8b4ea, 0xf0c4d8, 0xffd4bc, 0xffecc4], beam: 0.16,
      sun: { x: 94, y: 42, r: 11, colors: [0xffffff, 0xfffbe0, 0xffd870] }, shadow: { reach: 9, drop: 5, dim: 0.68 }, key: [17, 18, 19], men: [1.2, 1.2, 1.15],
      cloud: [0xfff2f4, 0xf2b4cc], trees: [0x8494b4, 0x6c7ca0],
      fence: { face: 0xf4e6e0, lit: 0xfffdf6, shade: 0xb498a8, rail: 0xc8aeb4 },
      lawn: [[0xa4cc58, 0x6ca438, 0x4a8428], [0x94c04c, 0x5e9630, 0x3e7622]], birds: true,
    },
    // What shows the hour is the sunburst behind the title, the deep blue and the
    // kite. The sun is where the rays come from, so the light on the men and
    // houses, and their shadows, lead away from there.
    afternoon: {
      sky: [0x0a44b0, 0x1260cc, 0x2480e4, 0x48a4f2, 0x84ccfc, 0xc4ecff], beam: 0,
      burst: { x: W / 2 + 6, y: 62, count: 22, color: 0xfff6c8, strength: 0.42, reach: 420 },
      sun: { x: W / 2 + 6, y: 62, r: 0 }, shadow: { reach: 4, drop: 3, dim: 0.66 }, key: [9, 26, 9], kite: true,
      cloud: [0xffffff, 0xbcdcf8], trees: [0x46923c, 0x2c702c],
      fence: { face: 0xdccca8, lit: 0xf2e6c8, shade: 0x988668, rail: 0xb4a07c },
      lawn: [[0x98cc44, 0x609e2c, 0x3e7c1e], [0x8abc38, 0x549224, 0x32701a]],
      rim: 0xfff2ac,
    },
    // Evening, after the sun has gone: a moon and stars, one last warm glow on the
    // skyline, fireflies, and light from the windows and the blasts.
    sunset: {
      sky: [0x060a22, 0x0b1134, 0x141a48, 0x2a2660, 0x5a3466, 0xb0586a], beam: 0,
      sun: { x: 94, y: 22, r: 0 }, // where the light comes from: the moon
      shadow: { reach: 6, drop: 4, dim: 0.84 }, key: [20, 18, 6],
      moon: true, night: true,
      cloud: [0x3e3870, 0x2a2654], trees: [0x171838, 0x0f102a],
      fence: { face: 0x2e2a4e, lit: 0x58507c, shade: 0x181634, rail: 0x221e40 },
      lawn: [[0x345448, 0x213c38, 0x15262c], [0x2c4a42, 0x1b3232, 0x112026]],
      rim: 0x8494dc, // moonlight on the edges that face it
      smoke: [0x2a2446, 0x584a74, 0xc4b0cc, 0x9078a0], ash: [0.84, 0.78, 0.98], daisy: 0x8c94c8,
      houses: [[0.54, 0.5, 0.7], [0.54, 0.5, 0.7]], lamp: 0xffd458, men: [0.86, 0.86, 0.98], tan: [0.9, 0.8, 0.66],
    },
  };
  const STARS = [[13, 40], [57, 9], [72, 33], [108, 11], [16, 58], [126, 52], [352, 10], [372, 29], [391, 12], [455, 26], [462, 58], [342, 52], [8, 15]];
  // Where the fireflies are: round the edges and on the lawn, clear of the title.
  const FIREFLIES = [[10, 66], [33, 108], [96, 62], [15, 130], [92, 137], [166, 138], [268, 141], [337, 135], [446, 135], [390, 116], [465, 96]];

  // A plain diamond kite in two colours, its string running down out of sight.
  function kite(x, y, color) {
    const [cx, cy] = lay.kite, [half, up, down] = [9, 11, 15];
    const dx = x - cx, dy = y - cy, edge = Math.abs(dx) / half + Math.abs(dy) / (dy < 0 ? up : down);
    if (edge <= 1) {
      if (edge > 0.8) return 0x3a0e08;
      if (dx === 0 || dy === 0) return 0x7a3010;
      return (dx < 0) === (dy < 0) ? 0xf0341c : 0xffd21c;
    }
    // The tail snakes down and away, with three bows tied along it.
    const tail = (at) => Math.round(cx + Math.sin((at - cy - down) / 4.4) * 4);
    for (const [by, bow] of [[cy + 21, 0xf0341c], [cy + 28, 0xffd21c], [cy + 35, 0xf0341c]]) {
      const bx = tail(by);
      if (Math.abs(y - by) <= 2 && Math.abs(x - bx) <= 3 && Math.abs(x - bx) >= Math.abs(y - by)) return bow;
    }
    if (dy > down && dy <= 35 && x === tail(y)) return 0x40302c;
    if (y > cy + 2 && x === Math.round(cx - (y - cy) * 0.55 - Math.sin((y - cy) / 30) * 5)) return 0xf4f0e0;
    return color;
  }

  // A colour with each channel scaled, and one part way between two colours.
  const tint = (color, [r, g, b]) => (Math.min(255, (color >> 16) * r) << 16) | (Math.min(255, ((color >> 8) & 255) * g) << 8) | Math.min(255, (color & 255) * b);
  const mix = (a, b, k) => {
    const at = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
    return at(16) | at(8) | at(0);
  };
  // Evening light from one side: it warms the edges that face it and the tops,
  // fading inwards. `toward` is 1 if the sun is to the right, else -1.
  function sunlit(pixels, toward, color) {
    const body = new Set(pixels.map(([x, y]) => `${x},${y}`));
    return pixels.map(([x, y, own]) => {
      const glow = !body.has(`${x + toward},${y}`) ? 0.7 : !body.has(`${x},${y - 1}`) ? 0.4 : !body.has(`${x + 2 * toward},${y}`) ? 0.3 : 0;
      return [x, y, glow ? mix(own, color, glow) : own];
    });
  }
  const lightened = (color, by) => {
    const up = (c) => Math.round(c + (255 - c) * by);
    return (up(color >> 16) << 16) | (up((color >> 8) & 255) << 8) | up(color & 255);
  };

  // Lamps, blasts and fireflies light whatever is near them, fading in fine
  // steps. The pixels marked in `keep` are left as they are.
  function glow(data, keep, [cx, cy, r, color, strength]) {
    for (let y = Math.max(3, cy - r); y < Math.min(H - 3, cy + r); y++) {
      for (let x = Math.max(3, cx - r); x < Math.min(W - 3, cx + r); x++) {
        const i = y * W + x;
        const k = Math.floor(strength * Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r) * 24 + BAYER[(y & 3) * 4 + (x & 3)] / 16) / 24;
        if (!k || keep[i]) continue;
        // Screen blending: dark things take the colour, bright ones hardly change.
        for (let c = 0; c < 3; c++) data[i * 4 + c] += ((color >> (16 - c * 8)) & 255) * k * (1 - data[i * 4 + c] / 255);
      }
    }
  }

  function sky(time, x, y) {
    const { sun, cloud } = time;
    let color = ramp(time.sky, y / (100 + DY), x, y);
    const angle = Math.atan2(y - sun.y, x - sun.x), far = Math.hypot(x - sun.x, y - sun.y);
    if (time.beam && Math.floor((angle / Math.PI) * 14 + 14) % 2) color = lightened(color, time.beam);
    if (time.burst) {
      // Broad wedges, fading a little with distance.
      const { x: bx, y: by, count, color: glow, strength, reach } = time.burst;
      const turn = (Math.atan2(y - by, x - bx) / Math.PI) * count + count;
      if (Math.floor(turn) % 2) color = mix(color, glow, strength * Math.max(0.3, 1 - Math.hypot(x - bx, y - by) / reach));
    }
    if (far < sun.r) color = ramp(sun.colors, far / sun.r, x, y);
    if (time.moon) {
      for (const [sx, sy] of STARS) {
        const d = Math.abs(x - sx) + Math.abs(y - sy);
        if (!d) color = 0xffffff;
        else if (d === 1 && (sx + sy) % 3 === 0) color = 0x8c98d0;
      }
      // A crescent: one disc with another bitten out of it.
      if (Math.hypot(x - sun.x, y - sun.y) <= 9 && Math.hypot(x - sun.x - 5, y - sun.y + 3) > 8) color = x + y > sun.x + sun.y + 1 ? 0xd8d4c4 : 0xfffbe4;
    }
    for (const [cx, cy, size] of [[29, 23, 0.62]]) {
      const puffs = [[cx - 17 * size, cy, 10 * size], [cx, cy - 6 * size, 15 * size], [cx + 18 * size, cy, 11 * size]];
      if (y < cy + 6 * size && within(x, y, puffs)) color = within(x, y + 4, puffs) && y < cy + 2 * size ? cloud[0] : cloud[1];
    }
    if (time.birds) {
      for (const [bx, by] of lay.birds.map(([bx, by]) => [bx < 0 ? W + bx : bx, by])) {
        const out = Math.abs(x - bx), up = by - y - Math.round(out * 0.55);
        if (out <= 5 && (up === 0 || (up === -1 && out < 4))) color = 0x2c2e58;
      }
    }
    return time.kite ? kite(x, y, color) : color;
  }

  // The lawn, and behind it the trees and sky.
  function yard(time, x, y) {
    const horizon = 98 + DY;
    if (y >= horizon) {
      // Mown stripes running away from us.
      const depth = (y - horizon) / (H - horizon), stripe = Math.floor((x - W / 2) / (14 + (y - horizon) * 0.8) + 40) % 2;
      return ramp(time.lawn[stripe], depth + (blotch(x, y * 2, 4) - 0.5) * 0.35, x, y);
    }
    const crowns = 70 + DY - blotch(x, 0, 23) * 24 - Math.sin(x / 5.3) * 2 + Math.sin(x / 2.1);
    if (y > crowns) return time.trees[blotch(x, y, 5) > 0.55 || y > crowns + 17 ? 1 : 0];
    return sky(time, x, y);
  }

  // White pickets along the back of the lawn, with two rails behind; null between.
  function fence({ fence: wood }, x, y) {
    const picket = x % 13, tip = 76 + DY + Math.abs(picket - 4) * 1.2;
    if (y >= 98 + DY) return null;
    if (picket < 9 && y > tip) {
      if (picket < 2 || y - tip < 1.5) return wood.lit;
      return picket > 6 ? wood.shade : wood.face;
    }
    const rail = y - DY;
    return (rail >= 82 && rail < 85) || (rail >= 92 && rail < 95) ? wood.rail : null;
  }

  // A house that has just been hit, drawn with the game's own burst, and its logs
  // and roof slats coming off. `house` holds the pixels the house covers, and
  // `toward` is 1 if the sun or moon is to the right, else -1.
  function explosion(dot, shade, house, pictures, cx, cy, ash, toward) {
    const pieces = new Map(); // pixel -> its colour, and what it is part of
    const put = (x, y, color, part) => pieces.set((cy + y) * W + cx + x, { color, part });
    let n = 0;
    for (const [x, y, color] of pictures.explosion(() => hash(n++, 29))) {
      const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255];
      const grey = r > 90 && Math.max(r, g, b) - Math.min(r, g, b) < 40;
      // Its smoke takes the colour of the evening. Each grey is a set of puffs.
      put(x, y, grey && ash ? tint(color, ash) : color, grey ? `smoke ${color}` : r > 200 && g > 130 ? 'flame' : 'debris');
    }
    for (const [kind, yaw, spin, dx, dy] of [['log', 0, 1, -24, -8], ['slat-green', 3, 1, -20, 12], ['log', 3, 0, 25, 10]]) {
      for (const [x, y, color] of pictures.fragment(kind, yaw, spin)) put(dx + x, dy + y, color, 'debris');
    }

    // On the house: soot round the hit, and the shadows of whatever is flying.
    for (const i of house) {
      const x = i % W, y = Math.floor(i / W);
      const far = Math.hypot(x - cx, y - cy - 4) + BAYER[(y & 3) * 4 + (x & 3)] / 4;
      const above = pieces.get(i - 5 * W + 3 * toward);
      const by = above && above.part !== 'flame' ? 0.52 : far < 22 ? 0.68 : far < 27 ? 0.84 : 1;
      if (by < 1) shade(x, y, by);
    }
    for (const [i, { color, part }] of pieces) {
      let own = color;
      // Each puff is dark underneath, except where the flash lights it.
      if (part.startsWith('smoke')) {
        const under = pieces.get(i + 3 * W - 2 * toward)?.part;
        if (under !== part) own = under === 'flame' ? mix(color, 0xffa830, 0.5) : tint(color, [0.64, 0.64, 0.72]);
      }
      dot(i % W, Math.floor(i / W), own);
    }
  }

  // One billowing cloud: overlapping puffs shaded together, lit from above.
  // Its colours are the edge below, the edge above, the lit part and the body.
  const SMOKE = [0x6e6066, 0xa89aa0, 0xfaf4f0, 0xd4c8c8];
  function smoke(dot, cx, cy, puffs, [under, over, light, body] = SMOKE) {
    const cloud = (x, y) => puffs.some(([dx, dy, r]) => Math.hypot(x - dx, y - dy) <= r + 0.4);
    const lit = (x, y) => puffs.some(([dx, dy, r]) => Math.hypot(x - dx + r / 3, y - dy + r / 3) <= r / 2);
    for (let y = -20; y <= 20; y++) {
      for (let x = -28; x <= 4; x++) {
        if (!cloud(x, y)) continue;
        const color = !cloud(x, y + 1) || !cloud(x - 1, y) ? under : !cloud(x, y - 1) || !cloud(x + 1, y) || !cloud(x, y + 3) ? over
          : lit(x, y) || !cloud(x, y - 2) ? light : body;
        dot(cx + x, cy + y, color);
      }
    }
  }

  // A tongue of flame `long` pixels from (x, y), `way` 1 for right or -1 for left.
  function flame(dot, x, y, way, long, wide) {
    for (let k = 0; k < long; k++) {
      const half = Math.round(wide * Math.sin(Math.PI * Math.min(1, (k + 2) / (long + 2))) * (0.7 + hash(k, long) * 0.6));
      for (let j = -half; j <= half; j++) {
        const v = Math.max(k / long, Math.abs(j) / (half + 1));
        dot(x + way * k, y + j, v < 0.34 ? 0xffffff : v < 0.55 ? 0xfff27a : v < 0.74 ? 0xffb414 : v < 0.9 ? 0xf2601a : 0xc0260c);
      }
    }
  }

  function muzzleBlast(dot, x, y) {
    flame(dot, x, y, 1, 21, 7);
    // Two shorter tongues splay out to the sides.
    for (const up of [-1, 1]) {
      for (let k = 2; k < 10; k++) {
        for (let j = 0; j < 2; j++) dot(x + k, y + up * (Math.round(k * 0.85) + j), k < 7 ? 0xfff27a : 0xf2601a);
      }
    }
  }

  function backblast(dot, x, y, colors) {
    smoke(dot, x, y, [[-17, -11, 4], [-18, 5, 4], [-13, -6, 6], [-12, 7, 5], [-8, -2, 5], [-9, 5, 4]], colors);
    flame(dot, x, y, -1, 12, 4);
  }

  // A framed panel with rounded corners.
  function panel(dot, colorAt) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.hypot(Math.max(0, 9 - x, x - (W - 10)), Math.max(0, 9 - y, y - (H - 10)));
        if (d > 9) continue;
        const edge = Math.min(x, y, W - 1 - x, H - 1 - y, 9 - d);
        dot(x, y, edge < 1 ? INK : edge < 3 ? (x / W + y / H < 1 ? 0xd8d0a0 : 0x5a5432) : colorAt(x, y));
      }
    }
  }

  // Grass clumps and daisies in front of the lettering, to plant it in the lawn.
  function foreground(time, dot) {
    const [tip, mid, deep] = time.lawn[0];
    const tuft = (x, y, tall, n) => {
      for (let blade = -3; blade <= 3; blade++) {
        const height = Math.max(2, Math.round(tall * (0.6 + hash(n, blade + 5) * 0.4)) - Math.abs(blade));
        for (let k = 0; k < height; k++) {
          dot(x + blade + Math.round((blade * k * k) / (height * height) * 2), y - k, k >= height - 2 ? tip : k < 2 ? deep : mid);
        }
      }
    };
    for (let n = 0; n < 16; n++) tuft(72 + n * 21 + Math.round(hash(n, 1) * 8), 125 + DY + Math.round(hash(n, 2) * 2), 7, n);
    for (let n = 16; n < 37; n++) tuft(8 + (n - 16) * 23 + Math.round(hash(n, 1) * 10), H - 4, 6, n);
    for (const [x, y] of [[92, 136], [138, 140], [177, 133], [253, 139], [295, 132], [344, 141]].map(([x, y]) => [x, y + DY])) {
      for (const [i, j] of [[-2, 0], [-1, 0], [1, 0], [2, 0], [0, -1], [0, 1], [-1, -1], [1, -1]]) dot(x + i, y + j, time.daisy || 0xffffff);
      dot(x, y, 0xffc414);
    }
  }

  // ---------- the lettering ----------
  // Adds one outline to the path, its corners rounded, or cut off for chrome.
  function trace(ctx, points, chamfer) {
    const n = points.length;
    const toward = (a, b, d) => {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(d, length / 2) / length;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    };
    points.forEach((p, i) => {
      const before = points[(i + n - 1) % n], after = points[(i + 1) % n], size = p[2];
      const start = toward(p, before, size), end = toward(p, after, size);
      ctx[i ? 'lineTo' : 'moveTo'](...(size ? start : p));
      if (!size) return;
      if (chamfer) ctx.lineTo(...end);
      else ctx.quadraticCurveTo(p[0], p[1], ...end);
    });
    ctx.closePath();
  }

  // A letter moulded in the game: the pixels it covers and their colours. Its
  // outlines are in picture pixels, the first round the outside and the rest
  // round holes; (cx, cy) is its middle.
  function mould(pictures, [outer, ...holes], cx, cy) {
    const draw = (points, into) => {
      trace(into, points.map(([x, y, size]) => [x - cx, cy - y, size]), false);
      return into;
    };
    const shape = draw(outer, new THREE.Shape());
    // Holes go round the other way to the outline, or their edges round inwards.
    shape.holes = holes.map((hole) => draw([...hole].reverse(), new THREE.Path()));
    const mask = new Uint8Array(W * H), colors = new Map();
    // With the pale sunlit edge the men have, or they sink into the trees. It
    // stops short of the foot, or it leaves a stray dot where a curve turns under.
    const cast = pictures.moulding(shape, ROUND), lit = sunlit(cast, -1, 0xe2f296);
    const covered = new Set(cast.map(([x, y]) => `${x},${y}`));
    for (const [k, [dx, dy, own]] of cast.entries()) {
      const color = covered.has(`${dx},${dy + 3}`) ? lit[k][2] : own;
      const i = (cy + dy) * W + cx + dx;
      mask[i] = 1;
      colors.set(i, tint(color, LETTER_LIFT));
    }
    // The palette now and then gives a single greyish pixel on a green face,
    // which reads as dirt: it takes its neighbour's colour.
    const warmth = (color) => (color >> 16) / (((color >> 8) & 255) || 1);
    for (const [i, color] of colors) {
      const around = [i - 1, i + 1, i - W, i + W].map((n) => colors.get(n)).filter((c) => c !== undefined);
      if (around.length >= 3 && !around.includes(color) && around.every((c) => warmth(color) > warmth(c) + 0.06)) colors.set(i, around[0]);
    }
    return { mask, colors };
  }

  // The pixels each letter covers, leaving out `skip` but keeping its room.
  function letters(bang, pictures, set, skip) {
    const scratch = document.createElement('canvas');
    scratch.width = W;
    scratch.height = H;
    const ctx = scratch.getContext('2d', { willReadFrequently: true }), out = [];
    const glyph = (ch) => (ch === '!' && bang.glyph) || GLYPHS[ch];
    for (const line of set) {
      const { text, sx, sy, gap, chamfer } = line, tall = 14 * sy;
      const wide = (ch) => (ch === ' ' ? 4 * sx : glyph(ch)[0] * sx + gap);
      const kern = (i) => KERNING[text.slice(i, i + 2)] || 0;
      const length = [...text].reduce((sum, ch, i) => sum + wide(ch) + kern(i), -gap);
      // Right of centre, but far enough left that the bazooka's flame breaks into
      // the first letter below.
      let pen = Math.round((W - length - SLANT * tall - line.depth * 0.6) / 2) + 6;
      for (const [n, ch] of [...text].entries()) {
        if (ch !== ' ' && ch !== skip) {
          const [width, ...outlines] = glyph(ch);
          const { top } = line, cut = chamfer && !(ch === '!' && bang.round);
          const placed = outlines.map((outline) => outline.map(([x, y, size]) => [pen + x * sx + SLANT * (14 - y) * sy, top + y * sy, size && size * sx * (cut ? 0.8 : 1)]));
          const letter = { ch, line, top, tall, left: Math.round(pen) };
          if (!chamfer && pictures) {
            Object.assign(letter, mould(pictures, placed, Math.round(pen + (width * sx) / 2 + SLANT * 7 * sy), Math.round(top + 7 * sy)));
          } else {
            ctx.clearRect(0, 0, W, H);
            ctx.beginPath();
            for (const outline of placed) trace(ctx, outline, cut);
            ctx.fill('evenodd');
            const data = ctx.getImageData(0, 0, W, H).data;
            letter.mask = new Uint8Array(W * H);
            for (let i = 0; i < W * H; i++) letter.mask[i] = data[i * 4 + 3] > 127 ? 1 : 0;
          }
          out.push(letter);
        }
        pen += wide(ch) + kern(n);
      }
    }
    return out;
  }

  // Marks `into` with `from` moved by (dx, dy) and swollen by r pixels.
  function stamp(into, from, dx, dy, r = 0) {
    for (let i = 0; i < from.length; i++) {
      if (!from[i]) continue;
      const x = (i % W) + dx, y = Math.floor(i / W) + dy;
      for (let j = -r; j <= r; j++) {
        for (let k = -r; k <= r; k++) {
          if (k * k + j * j <= r * r + 1 && x + k >= 0 && x + k < W && y + j >= 0 && y + j < H) into[(y + j) * W + x + k] = 1;
        }
      }
    }
    return into;
  }

  // The uncovered pixels that can be reached from the edge of the picture, so not
  // the holes in letters.
  function outsideOf(mask) {
    const seen = new Uint8Array(W * H), queue = [];
    const visit = (i) => {
      if (seen[i] || mask[i]) return;
      seen[i] = 1;
      queue.push(i);
    };
    for (let x = 0; x < W; x++) {
      visit(x);
      visit((H - 1) * W + x);
    }
    for (let y = 0; y < H; y++) {
      visit(y * W);
      visit(y * W + W - 1);
    }
    for (const i of queue) {
      if (i % W > 0) visit(i - 1);
      if (i % W < W - 1) visit(i + 1);
      if (i >= W) visit(i - W);
      if (i < W * (H - 1)) visit(i + W);
    }
    return seen;
  }

  // The wet highlights of a boiled sweet: on each part of the letter, a streak
  // down its left side broken near the foot, and light coming back off the bottom.
  function shine(mask, dot) {
    const rows = [];
    for (let y = 0; y < H; y++) {
      const row = mask.subarray(y * W, (y + 1) * W), from = row.indexOf(1);
      if (from >= 0) rows.push({ y, from, to: row.lastIndexOf(1) });
    }
    const parts = [];
    rows.forEach((row, i) => {
      if (!i || row.y > rows[i - 1].y + 1) parts.push([]);
      parts[parts.length - 1].push(row);
    });
    for (const part of parts) {
      const tall = part.length, long = tall > 20;
      part.forEach(({ y, from, to }, i) => {
        const k = i / tall, streak = long ? (i > 2 && k < 0.56) || (k > 0.64 && k < 0.72) : i > 1 && i < 6;
        if (streak) {
          dot(from + 3, y, 0xffffff);
          dot(from + 4, y, long && k < 0.24 ? 0xffffff : 0xffc8c4);
        }
        if (i === 2) for (let x = from + 5; x < to - (long ? 3 : 5); x++) dot(x, y, 0xffb0aa);
        if (i === tall - 3) for (let x = from + 5; x < to - 2; x++) dot(x, y, 0xff7a68);
      });
    }
  }

  // Title art of the time was 8-bit: cuts the finished picture down to its own 255
  // colours (and clear), by splitting the widest spread of colours until there are
  // that many.
  function indexed(data) {
    const used = new Map(); // colour -> pixels
    const colorAt = (i) => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) used.set(colorAt(i), (used.get(colorAt(i)) || 0) + 1);
    const channel = (color, c) => (color >> (16 - c * 8)) & 255;
    const box = (list) => {
      const spread = [0, 1, 2].map((c) => {
        const values = list.map(([color]) => channel(color, c));
        return Math.max(...values) - Math.min(...values);
      });
      const axis = spread.indexOf(Math.max(...spread)), weight = list.reduce((sum, [, n]) => sum + n, 0);
      return { list, axis, weight, score: spread[axis] * Math.sqrt(weight) };
    };
    const boxes = [box([...used])];
    while (boxes.length < 255) {
      const widest = boxes.reduce((best, other) => (other.score > best.score ? other : best));
      if (!widest.score) break;
      const { list, axis, weight } = widest;
      list.sort((a, b) => channel(a[0], axis) - channel(b[0], axis));
      let k = 0, run = 0;
      while (k < list.length - 1 && run + list[k][1] <= weight / 2) run += list[k++][1];
      k = Math.max(1, k);
      boxes.splice(boxes.indexOf(widest), 1, box(list.slice(0, k)), box(list.slice(k)));
    }
    const palette = new Map();
    for (const { list, weight } of boxes) {
      const mean = [0, 1, 2].map((c) => Math.round(list.reduce((sum, [color, n]) => sum + channel(color, c) * n, 0) / weight));
      for (const [color] of list) palette.set(color, mean);
    }
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) data.set(palette.get(colorAt(i)), i);
  }

  const STYLES = {
    morning: { name: 'Backyard morning', note: 'A pale sun just up, pink clouds and birds.' },
    afternoon: { name: 'Backyard afternoon', note: 'A sunburst, summer cloud and a kite.' },
    sunset: { name: 'Backyard evening', note: 'Moon, stars and fireflies, with the lamps on.' },
  };
  // The logo shows the time of day it is now: morning from 5, afternoon from
  // noon and evening from 6. `?time=` shows another, as for the battlefield
  // (daylight.js), whose test copy steps through them.
  const hour = new Date().getHours();
  const ASKED = { morning: 'morning', noon: 'afternoon', evening: 'sunset', night: 'sunset' };
  const DEFAULT = ASKED[/[?&]time=(\w+)/.exec(root.location?.search || '')?.[1]]
    || (hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'sunset');
  // The men on the lawn, side on, aiming at each other:
  // [team, kind, pose, facing, x, feet y, mirrored], x below nought from the
  // right and y as in the wide arrangement. The bazooka man is drawn facing away
  // and mirrored, or his tube hides his face.
  // Both men keep the same clear space to the frame: the green one's smoke on the
  // left, the tan one's base on the right.
  const CAST = [['green', 'rocket', 'kneel', 6, 66, 124, true], ['tan', 'rifle', 'kneel', 6, -38, 124]];
  const BIG = 1.8; // times their size in the game
  const EDGE = 0xfffbe0, LAMPLIT_EDGE = 0xffd890; // round each man, so he stands out

  // The side the light comes from: a man or house at `x` is drawn lit from it,
  // `key` being how far to that side, how high and how far to the front.
  const lit_from = (side, x, [aside, up, front], turn = 1) => [turn * Math.sign(side - x) * aside, up, front];

  // A man's picture as the logo shows him, as [dx, dy, colour] from where he
  // stands at `x`: a thick pale ring, a dark line inside it so he stands out
  // from whatever is behind him, then the man in this hour's light.
  function dress(team, pixels, x, time, side) {
    const out = [];
    for (const [radius, colour] of [[3, time.night ? LAMPLIT_EDGE : EDGE], [1, INK]]) {
      const ring = new Map();
      for (const [dx, dy] of pixels) {
        for (let j = -radius; j <= radius; j++) {
          for (let k = -radius; k <= radius; k++) {
            if (k * k + j * j <= radius * radius + 1) ring.set(`${dx + k},${dy + j}`, [dx + k, dy + j, colour]);
          }
        }
      }
      out.push(...ring.values());
    }
    // Their green plastic is brightened a little, or he is lost against the
    // grass.
    const lift = team === 'green' ? [1.02, 1.13, 0.9] : [1, 1, 1];
    // After dark each man is lit by the blast nearest him: the bazooka man by
    // his own flash, the tan one by the house going up, or moonlight turns him
    // grey.
    const rim = time.night ? (team === 'green' ? 0xffb050 : 0xffc070) : time.rim;
    const lit = rim ? sunlit(pixels, Math.sign(side - x), rim) : pixels;
    const dim = team === 'green' ? time.men : time.tan;
    for (const [dx, dy, color] of lit) out.push([dx, dy, tint(dim ? tint(color, dim) : color, lift)]);
    return out;
  }

  // `pictures` draws the game's own soldiers and houses, as { portrait, building }.
  // Without it the yard is empty of both. `layout` is 'wide' or 'tall'. For the
  // easter egg, `egg` may leave out the "!" (`bang: false`) or all of the tan
  // man but his base (`tan: 'base'`), and keep every colour (`raw`). Gives where
  // things are, and which pixels the "!" covers.
  function draw(canvas, id, pictures, bangId, layout, egg = {}) {
    lay = LAYOUTS[layout] || LAYOUTS.wide;
    ({ W, H } = lay);
    DY = H - LAYOUTS.wide.H;
    const key = TIMES[id] ? id : DEFAULT, bang = BANGS[bangId] || BANGS[DEFAULT_BANG];
    const [sunX, sunY] = lay.suns[key], base = TIMES[key];
    // Everything is lit from the side the wide arrangement's sun is on, wherever
    // the tall one shows it: so both use the very same men and houses.
    const side = LAYOUTS.wide.suns[key][0];
    const time = { ...base, sun: { ...base.sun, x: sunX, y: sunY }, burst: base.burst && { ...base.burst, x: sunX, y: sunY } };
    // Toy log houses at the back of the lawn: [type, spot (for its roof), x, y].
    // The right one stands far enough over that the rifle does not end on its post.
    const built = [['hut', 11, ...lay.hut], ['hut', 0, W - lay.burning[0], lay.burning[1]]];
    const [blastX, blastY] = [W - lay.blast[0], lay.blast[1]];
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d'), picture = ctx.createImageData(W, H), data = picture.data;
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const dot = (x, y, color) => {
      if (inside(x, y)) data.set([color >> 16, (color >> 8) & 255, color & 255, 255], (y * W + x) * 4);
    };
    const shade = (x, y, by) => {
      if (!inside(x, y) || Math.min(x, y, W - 1 - x, H - 1 - y) < 3) return;
      for (let k = 0; k < 3; k++) data[(y * W + x) * 4 + k] *= by;
    };
    // For things that must not spill on to the frame or past its rounded corners.
    const framed = (x, y, color) => {
      const corner = Math.hypot(Math.max(0, 9 - x, x - (W - 10)), Math.max(0, 9 - y, y - (H - 10)));
      if (x > 2 && x < W - 3 && y > 2 && y < H - 3 && corner <= 6) dot(x, y, color);
    };
    const paint = (mask, color) => {
      for (let i = 0; i < mask.length; i++) if (mask[i]) dot(i % W, Math.floor(i / W), color);
    };
    panel(dot, (x, y) => yard(time, x, y));
    const pickets = new Uint8Array(W * H);
    for (let y = 70 + DY; y < 98 + DY; y++) {
      for (let x = 3; x < W - 3; x++) {
        const wood = fence(time, x, y);
        if (wood === null) continue;
        dot(x, y, wood);
        pickets[y * W + x] = 1;
      }
    }
    const lights = []; // [x, y, reach, colour, strength], lit after dark
    // The men are rendered lit from this hour's side of the sky: how far to that
    // side, how high and how far to the front. The houses keep the game's own
    // angle, mirrored if need be, or their flat colours turn muddy.
    const from = (x, key, turn) => lit_from(side, x, key, turn);
    const houses = (pictures ? built : []).map(([type, spot, x, y]) => {
      let { pixels } = pictures.building(type, spot, 0.78, 0.5, from(x, [15, 20, 13]));
      // Trim the stray red outside the roof's edging: the beam ends, and the
      // gable where it overhangs the walls. That can leave a pixel hanging loose.
      const across = pixels.map(([dx]) => dx), left = Math.min(...across), right = Math.max(...across);
      const beyond = (dx) => dx < left + 6 || dx > right - 6;
      const red = (c) => ((c >> 8) & 255) < (c >> 16) * 0.56;
      pixels = pixels.filter(([dx, , c]) => dx > left && dx < right && !(beyond(dx) && red(c)));
      const kept = new Set(pixels.map(([dx, dy]) => `${dx},${dy}`));
      pixels = pixels.filter(([dx, dy]) => !beyond(dx) || kept.has(`${dx - Math.sign(dx)},${dy}`));
      return { x, y, pixels };
    });
    const men = (pictures ? CAST : []).map(([team, kind, pose, facing, across, down, mirrored]) => {
      const x = across < 0 ? W + across : across, y = down + DY;
      // A mirrored man is lit from the other side, and ends up right.
      const image = pictures.portrait(team, kind, pose, facing, BIG, from(x, time.key, mirrored ? -1 : 1),
        team === 'tan' && egg.tan === 'base' ? { man: false } : undefined);
      const turn = (points) => (mirrored && points ? points.map(([px, py, ...rest]) => [-1 - px, py, ...rest]) : points);
      return { team, kind, x, y, pixels: turn(image.pixels), muzzle: turn(image.muzzle), rear: turn(image.rear) };
    });
    const text = lines(lay.grow);
    const all = letters(bang, pictures, text, egg.bang === false ? '!' : '');
    const words = text.map((line) => {
      const set = all.filter((l) => l.line === line), face = new Uint8Array(W * H);
      for (const l of set) stamp(face, l.mask, 0, 0);
      const body = face.slice();
      for (let d = 1; d <= line.depth; d++) stamp(body, face, Math.round(d * 0.6), d);
      return { line, set, face, body };
    });

    // Whatever stands on the lawn throws a shadow on it away from the sun or moon,
    // so they fan out from under it: long in the morning, short in the afternoon
    // and faint at night.
    const ground = new Uint8Array(W * H), { reach, drop, dim: darkness } = time.shadow;
    const cast = (mask, from, swell = 2) => {
      const thrown = new Uint8Array(W * H);
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        const x = i % W, to = x + Math.round(Math.max(-reach, Math.min(reach, (x - side) / 14)));
        if (inside(to, Math.floor(i / W) + drop)) thrown[i + drop * W + to - x] = 1;
      }
      const spread = stamp(new Uint8Array(W * H), thrown, 0, 0, swell);
      for (let i = from * W; i < spread.length; i++) if (spread[i]) ground[i] = 1;
    };
    const silhouette = ({ pixels, x, y }) => {
      const mask = new Uint8Array(W * H);
      for (const [dx, dy] of pixels) if (inside(x + dx, y + dy)) mask[(y + dy) * W + x + dx] = 1;
      return mask;
    };
    cast(pickets, 98 + DY, 0);
    for (const house of houses) cast(silhouette(house), 98 + DY);
    // Of the men and letters only the feet throw it: any higher, and it leaves
    // dark stripes on whatever is behind them.
    for (const man of men) cast(silhouette(man), 114 + DY);
    for (const word of words) cast(word.body, 114 + DY);
    for (let i = 0; i < ground.length; i++) if (ground[i]) shade(i % W, Math.floor(i / W), darkness);

    const hit = new Set(); // where the second house, the one hit, shows
    for (const [n, { x, y, pixels: built }] of houses.entries()) {
      let pixels = built;
      if (time.houses) {
        // Window glass is the only dark blue on a house: light it.
        const glass = (c) => (c & 255) > (c >> 16) + 10 && (c >> 16) < 90 && ((c >> 8) & 255) < 90;
        const panes = pixels.filter(([, , color]) => glass(color));
        if (panes.length) lights.push([x + panes[panes.length >> 1][0], y + panes[panes.length >> 1][1] + 4, 26, 0xffa838, 0.6]);
        pixels = sunlit(pixels, Math.sign(side - x), time.rim)
          .map(([dx, dy, color], k) => [dx, dy, glass(built[k][2]) ? time.lamp : tint(color, time.houses[n])]);
      }
      for (const [dx, dy, color] of pixels) {
        if (!(x + dx > 2 && x + dx < W - 3 && y + dy > 2)) continue;
        dot(x + dx, y + dy, color);
        if (n === 1) hit.add((y + dy) * W + x + dx);
      }
    }
    // One of them has just been hit.
    if (pictures) explosion(dot, shade, hit, pictures, blastX, blastY, time.ash, Math.sign(side - blastX));
    lights.push([blastX, blastY + 2, 40, 0xffa030, 0.45], [time.sun.x, time.sun.y, 22, 0x8090d0, 0.4]);

    const title = new Uint8Array(W * H); // everywhere the lettering and its ink line reach
    for (const { line, set, face, body } of words) {
      // One ink line round the whole word, thinner inside holes so they stay open.
      const near = stamp(new Uint8Array(W * H), body, 0, 0, 1), far = stamp(new Uint8Array(W * H), body, 0, 0, 2);
      const outside = outsideOf(body);
      const ink = far.map((on, i) => near[i] || (on && outside[i]));
      // Close any pinhole left in the line, which would show as a speck of sky.
      for (let i = W; i < ink.length - W; i++) if (ink[i - 1] && ink[i + 1] && ink[i - W] && ink[i + W]) ink[i] = 1;
      paint(ink, INK);
      stamp(title, far, 0, 0);
      const looks = (ch) => (ch === '!' ? bang.look : line.chamfer ? CHROME : PLASTIC);
      for (let d = line.depth; d > 0; d--) {
        for (const l of set) paint(stamp(new Uint8Array(W * H), l.mask, Math.round(d * 0.6), d), looks(l.ch).side[d > line.depth / 2 ? 1 : 0]);
      }
      paint(stamp(new Uint8Array(W * H), face, 0, 0, 1), INK);
      for (const l of set) {
        if (l.colors) {
          for (const [i, color] of l.colors) dot(i % W, Math.floor(i / W), color);
          continue;
        }
        const look = looks(l.ch), has = (x, y) => inside(x, y) && l.mask[y * W + x];
        for (let i = 0; i < l.mask.length; i++) {
          if (!l.mask[i]) continue;
          const x = i % W, y = Math.floor(i / W);
          // A one-pixel checker where two bands meet.
          let v = (y - l.top + ((x + y) & 1) - 0.5) / l.tall;
          if (look.horizon && Math.abs(v - look.horizon) < 0.09) v += Math.sin(x / 9) * 0.03 + Math.sin(x / 3.7) * 0.015;
          let color = look.bands.reduce((found, [from, c]) => (v >= from ? c : found), look.bands[0][1]);
          // Light falls from the top left, so it stops where an edge turns under.
          if (!has(x, y - 1) || (!has(x - 1, y) && has(x, y + 3))) color = look.light;
          else if (!has(x, y + 1) || !has(x + 1, y)) color = look.shade;
          else if (look.gloss && v < 0.55 && ((has(x, y - 2) && !has(x, y - 3)) || (has(x - 2, y) && !has(x - 3, y)))) color = look.gloss;
          dot(x, y, color);
        }
        if (l.ch === '!' && bang.shine) shine(l.mask, dot);
      }
    }
    // Glints, where the light would catch.
    const glint = (x, y, reach) => {
      for (let k = -reach; k <= reach; k++) {
        dot(x + k, y, 0xffffff);
        dot(x, y + k, 0xffffff);
      }
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-2, -2], [2, 2], [2, -2], [-2, 2]]) dot(x + i, y + j, Math.abs(i) > 1 ? 0xfff4ac : 0xffffff);
    };
    const chrome = all.filter((l) => l.line.chamfer), edge = (l, across) => l.left + Math.round(across * l.line.sx + SLANT * l.tall);
    glint(edge(chrome[2], 0.6), chrome[2].top + 1, 6);
    if (chrome[7]) glint(edge(chrome[7], 1), chrome[7].top + 2, 5);
    foreground(time, framed);

    const solid = title.slice(); // the lettering, the men and their flames: never washed over
    for (const { team, kind, x, y, pixels, muzzle, rear } of men) {
      for (const [dx, dy, color] of dress(team, pixels, x, time, side)) {
        framed(x + dx, y + dy, color);
        if (inside(x + dx, y + dy)) solid[(y + dy) * W + x + dx] = 1;
      }
      // A bazooka throws flame from its mouth and a bigger cloud out behind.
      if (kind === 'rocket') {
        const middle = (end) => end[end.length >> 1];
        const [mx, my] = middle(muzzle), [rx, ry] = middle(rear);
        lights.push([x + mx + 6, y + my, 34, 0xffa828, 0.55], [x + rx - 4, y + ry, 20, 0xff9830, 0.4]);
        backblast(framed, x + rx, y + ry, time.smoke);
        // The flame breaks into the title: where it does, a thin dark edge keeps
        // the two apart.
        const flames = new Map();
        muzzleBlast((px, py, color) => flames.set(py * W + px, color), x + mx, y + my);
        for (const i of flames.keys()) {
          solid[i] = 1;
          for (const n of [i - 1, i + 1, i - W, i + W]) if (title[n] && !flames.has(n)) framed(n % W, Math.floor(n / W), INK);
        }
        for (const [i, color] of flames) framed(i % W, Math.floor(i / W), color);
      }
    }
    if (time.night) {
      for (const light of lights) glow(data, solid, light);
      const clear = (x, y, color) => { if (!solid[y * W + x]) framed(x, y, color); };
      for (const [x, y] of FIREFLIES.map(([x, y]) => [Math.round((x * W) / LAYOUTS.wide.W), y + DY])) {
        glow(data, solid, [x, y, 6, 0xc8f040, 0.65]);
        for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) clear(x + i, y + j, 0xc4e850);
        clear(x, y, 0xfcffd0);
      }
    }
    if (!egg.raw) indexed(data);
    ctx.putImageData(picture, 0, 0);
    const bazooka = men.find((man) => man.muzzle?.length);
    const end = (points) => points?.length && [bazooka.x + points[points.length >> 1][0], bazooka.y + points[points.length >> 1][1]];
    // The "!" and its ink line, if it is there.
    const letter = all.find((l) => l.ch === '!');
    let mark = null;
    if (letter) {
      const body = stamp(new Uint8Array(W * H), letter.mask, 0, 0);
      for (let d = 1; d <= letter.line.depth; d++) stamp(body, letter.mask, Math.round(d * 0.6), d);
      mark = stamp(new Uint8Array(W * H), body, 0, 0, 2);
    }
    return { muzzle: end(bazooka?.muzzle), rear: end(bazooka?.rear), tan: [W - 38, CAST[1][5] + DY], mark };
  }

  // ---------- the easter egg ----------
  const rgbOf = (data, i) => (data[4 * i] << 16) | (data[4 * i + 1] << 8) | data[4 * i + 2];
  // The colour of a palette (but its first, which is clear) nearest to `color`.
  function matcher(palette) {
    const found = new Map();
    return (color) => {
      let best = found.get(color);
      if (best !== undefined) return best;
      let far = Infinity;
      for (let k = 1; k < palette.length; k++) {
        const c = palette[k], r = (c >> 16) - (color >> 16), g = ((c >> 8) & 255) - ((color >> 8) & 255), b = (c & 255) - (color & 255);
        if (r * r + g * g + b * b < far) [best, far] = [k, r * r + g * g + b * b];
      }
      found.set(color, best);
      return best;
    };
  }

  // A picture from [dx, dy, colour] about its anchor, later pixels over earlier,
  // as palette numbers, 0 clear.
  function sprite(pixels, nearest) {
    const across = pixels.map(([x]) => x), down = pixels.map(([, y]) => y);
    const [x, y] = [Math.min(...across), Math.min(...down)], w = Math.max(...across) - x + 1, h = Math.max(...down) - y + 1;
    const made = new Uint8Array(w * h);
    for (const [dx, dy, color] of pixels) made[(dy - y) * w + dx - x] = nearest(color);
    return { x, y, w, h, p: btoa(String.fromCharCode(...made)) };
  }

  // Turned `angle` clockwise about its anchor, each pixel from its nearest.
  function turned(pixels, angle) {
    const at = new Map(pixels.map(([x, y, color]) => [`${x},${y}`, color]));
    const reach = Math.ceil(Math.max(...pixels.map(([x, y]) => Math.hypot(x, y)))) + 1;
    const cos = Math.cos(angle), sin = Math.sin(angle), out = [];
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const color = at.get(`${Math.round(x * cos + y * sin)},${Math.round(y * cos - x * sin)}`);
        if (color !== undefined) out.push([x, y, color]);
      }
    }
    return out;
  }
  const TURNS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * Math.PI) / 4);

  // Draws the easter egg's pictures ahead, for tools/bake.py, all in the logo's
  // own colours: the patches of it with only the tan man's base, with its "!"
  // and without; the "!" turned each way; and him flying off his base,
  // crawling, getting up, carrying the "!" and walking home.
  function tumble(pictures, id, layout) {
    const canvas = document.createElement('canvas');
    const shot = (egg) => {
      const made = draw(canvas, id, pictures, undefined, layout, egg);
      return { ...made, data: canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data };
    };
    const full = shot({}), whole = shot({ raw: true }), wide = canvas.width;
    const empty = shot({ bang: false, tan: 'base', raw: true }), alone = shot({ tan: 'base', raw: true });
    const seen = new Set();
    for (let i = 0; i < full.data.length / 4; i++) if (full.data[4 * i + 3]) seen.add(rgbOf(full.data, i));
    const palette = [-1, ...seen], nearest = matcher(palette);
    const patch = (without) => {
      let [x0, y0, x1, y1] = [Infinity, Infinity, 0, 0];
      for (let i = 0; i < whole.data.length / 4; i++) {
        if (rgbOf(whole.data, i) === rgbOf(without.data, i)) continue;
        const x = i % wide, y = Math.floor(i / wide);
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
      }
      const pixels = [];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) pixels.push([x - x0, y - y0, rgbOf(without.data, y * wide + x)]);
      return { ...sprite(pixels, nearest), x: x0, y: y0 };
    };

    // The "!" as it stands, about its middle.
    const marked = [];
    full.mark.forEach((on, i) => on && marked.push([i % wide, Math.floor(i / wide), rgbOf(alone.data, i)]));
    const middle = (axis) => Math.round((Math.min(...marked.map((p) => p[axis])) + Math.max(...marked.map((p) => p[axis]))) / 2);
    const home = [middle(0), middle(1)];
    const mark = marked.map(([x, y, color]) => [x - home[0], y - home[1], color]);

    const key = TIMES[id] ? id : DEFAULT, time = TIMES[key], side = LAYOUTS.wide.suns[key][0];
    const [tx, ty] = full.tan;
    const tan = (kind, pose, dir, options) => {
      const image = pictures.portrait('tan', kind, pose, dir, BIG, lit_from(side, tx, time.key), { base: false, ...options });
      return { ...image, pixels: dress('tan', image.pixels, tx, time, side) };
    };
    const man = (kind, pose, dir, options) => sprite(tan(kind, pose, dir, options).pixels, nearest);
    const spins = TURNS.map((spin) => {
      const image = tan('rifle', 'kneel', 6, { spin });
      const [cx, cy] = image.centre.map(Math.round);
      return { centre: [cx, cy], pixels: image.pixels.map(([x, y, c]) => [x - cx, y - cy, c]) };
    });
    // Facing right (2) and left (6): walking with the "!" overhead, and walking.
    const each = (make) => ({ 2: WALKS.map((walk) => make(walk, 2)), 6: WALKS.map((walk) => make(walk, 6)) });
    return {
      palette, muzzle: full.muzzle, rear: full.rear, tan: full.tan,
      middle: [tx + spins[0].centre[0], ty + spins[0].centre[1]],
      empty: patch(empty), alone: patch(alone),
      home, mark: TURNS.map((angle) => sprite(turned(mark, angle), nearest)),
      spins: spins.map(({ pixels }) => sprite(pixels, nearest)),
      crawl: man('rifle_prone', 'prone', 6), kneel: man('rifle_kneel', 'kneel', 6),
      hoist: { 2: man('rifle', 'hoist', 2), 6: man('rifle', 'hoist', 6) },
      carry: each((walk, dir) => man('rifle', 'hoist', dir, { legs: walk })),
      walk: each((walk, dir) => man('rifle', walk, dir)),
    };
  }
  const WALKS = ['walk0', 'walk2', 'walk4', 'walk6'];

  // The easter egg's frames, at 12 a second. A rocket knocks the tan man off his
  // base and out of the picture, and the "!" off the title, which bounces down
  // in front of the base. He crawls back to it, gets up with it, puts it back
  // and returns to his base.
  const RATE = 12;
  const HIT = 6, GONE = 19, CRAWL = 50, GRAB = 74, RISE = 78, CARRY = 80;
  const HEARD = { 0: 'shot', [HIT]: 'boom', [GONE - 1]: 'fall', [GRAB]: 'knock' };

  // `art` is assets/egg.js, `burst` the game's explosion and `hear(kind)` makes
  // the sounds; `done` is called at the end.
  function play(canvas, art, burst, hear, done) {
    const layout = canvas.dataset.layout, egg = art[DEFAULT][layout], { W: wide, H: tall } = LAYOUTS[layout];
    const ctx = canvas.getContext('2d'), base = ctx.getImageData(0, 0, wide, tall);
    const picture = ctx.createImageData(wide, tall), shaken = ctx.createImageData(wide, tall), data = picture.data;
    const nearest = matcher(egg.palette);
    const unpack = (s) => ({ ...s, p: Uint8Array.from(atob(s.p), (c) => c.charCodeAt(0)) });
    const both = (set) => ({ 2: set[2].map(unpack), 6: set[6].map(unpack) });
    const empty = unpack(egg.empty), alone = unpack(egg.alone), crawl = unpack(egg.crawl), kneel = unpack(egg.kneel);
    const mark = egg.mark.map(unpack), spins = egg.spins.map(unpack), carry = both(egg.carry), walk = both(egg.walk);
    const hoist = { 2: unpack(egg.hoist[2]), 6: unpack(egg.hoist[6]) };
    const [mx, my] = egg.muzzle, [rx, ry] = egg.rear, [tx, ty] = egg.tan, [hx, hy] = egg.home, [cx, cy] = egg.middle;
    // Well out past the right edge, and just past it, where he crawls back from.
    const off = wide + 64, near = wide + 30;
    let n = 0;
    const blast = burst(() => hash(n++, 47));

    // The "!" bounces off the lawn, once off the left edge, and comes to rest in
    // front of the base: [when it lands, where, how high it went on the way].
    const floor = ty - 8, lying = [tx - 70, floor];
    const bounces = [[HIT, egg.home, 0], [HIT + 9, [wide * 0.42, floor], 46], [HIT + 18, [16, floor - 16], 54],
      [HIT + 26, [wide * 0.24, floor], 40], [HIT + 33, [wide * 0.46, floor], 24], [HIT + 39, lying, 12]];
    const REST = bounces[bounces.length - 1][0];
    for (const [when] of bounces.slice(1)) HEARD[when] = HEARD[when] || 'knock';

    // Back to the "!", a little behind it, then to under its place, where he
    // puts it back, and home: facing the way he goes.
    const start = lying[0] + 62, toward = (a, b) => (b > a ? 2 : 6);
    const going = toward(start, hx), coming = toward(hx, tx);
    const PUT = CARRY + Math.max(8, Math.ceil(Math.abs(hx - start) / 4)), PLACED = PUT + 8;
    const BACK = PLACED + Math.max(6, Math.ceil(Math.abs(tx - hx) / 4));
    // He turns to face the green man, then kneels.
    const HOME = BACK + 3, END = HOME + 4;
    HEARD[PLACED] = HEARD[HOME] = 'knock';
    // Where the "!" lies across his raised hands, standing at x, held in from
    // the edge of the picture.
    const held = (x, dir) => [Math.min(x, wide - 1 - mark[6].x - mark[6].w), ty + hoist[dir].y - 2];

    const set = (x, y, k) => {
      if (x < 0 || x >= wide || y < 0 || y >= tall) return;
      const c = egg.palette[k];
      data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * wide + x) * 4);
    };
    const dot = (x, y, color) => set(Math.round(x), Math.round(y), nearest(color));
    const stamped = ({ x, y, w, p }, ax, ay) => {
      for (let i = 0; i < p.length; i++) if (p[i]) set(Math.round(ax) + x + (i % w), Math.round(ay) + y + Math.floor(i / w), p[i]);
    };
    const puff = (x, y, r, color, thin) => {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= r * r && !(thin && (Math.round(x) + dx + Math.round(y) + dy) & 1)) dot(x + dx, y + dy, color);
        }
      }
    };
    // A ragged cloud, its edge broken and its top catching the light.
    const cloud = (x, y, r, color, thin, seed) => {
      const top = tint(color, [1.3, 1.3, 1.28]);
      for (let dy = -r - 3; dy <= r + 3; dy++) {
        for (let dx = -r - 3; dx <= r + 3; dx++) {
          const edge = r * (0.72 + hash(Math.floor((Math.atan2(dy, dx) + 4) * 3), seed) * 0.5), d = Math.hypot(dx, dy);
          const odd = (Math.round(x) + dx + Math.round(y) + dy) & 1;
          if (d <= edge && !(odd && (thin || d > edge - 2))) dot(x + dx, y + dy, dy < -r / 3 && d > r / 3 ? top : color);
        }
      }
    };
    // A ragged tongue of fire from (x, y) toward `angle`, hot at its root.
    const fire = (x, y, angle, long, wide_, seed) => {
      for (let k = long; k >= 0; k -= 2) {
        const v = k / long, r = Math.round(wide_ * (1 - v * 0.7) * (0.75 + hash(seed, k) * 0.5));
        const side = (hash(k, seed) - 0.5) * wide_ * v;
        puff(x + Math.cos(angle) * k - Math.sin(angle) * side, y + Math.sin(angle) * k + Math.cos(angle) * side,
          Math.max(1, r), v < 0.2 ? 0xffffff : v < 0.45 ? 0xfff27a : v < 0.65 ? 0xffb414 : v < 0.85 ? 0xf2601a : 0xc0260c);
      }
    };
    // Where the "!" has bounced to, and how it is turned.
    const bounce = (frame) => {
      const i = bounces.findIndex(([when]) => when > frame), [t0, a] = bounces[i - 1], [t1, b, high] = bounces[i];
      const k = (frame - t0 + 1) / (t1 - t0);
      const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k - Math.sin(Math.min(1, k) * Math.PI) * high;
      return [x, y, frame >= t1 - 1 && i === bounces.length - 1 ? 6 : (b[0] < a[0] ? 8 - (frame % 8) : frame) % 8];
    };

    const show = (frame) => {
      data.set(base.data);
      const patch = frame < HIT ? null : frame < PLACED ? empty : frame < HOME ? alone : null;
      if (patch) stamped(patch, 0, 0);
      const step = Math.floor(frame / 2) % WALKS.length;

      // The bazooka fires, and its rocket flies flat with a straight smoke trail.
      if (frame < 3) {
        for (const [k, [dx, dy, r]] of [[-14, -6, 8], [-22, 4, 10], [-28, -4, 7]].entries()) {
          cloud(rx + dx * (1 + frame / 3), ry + dy - frame * 2, r + frame - (k & 1), 0xd8d0c8, frame > 1, k);
        }
        fire(mx, my, 0, 34 - frame * 8, 9 - frame * 2, frame);
      }
      if (frame > 0 && frame < HIT) {
        const along = (k) => mx + (tx - 20 - mx) * k, x = Math.round(along(frame / HIT));
        for (let t = 1; t < frame; t++) cloud(along(t / HIT) - 10, my, 2 + Math.min(3, frame - t - 1), 0xd8d0c8, frame - t > 2, t);
        fire(x - 8, my, Math.PI, 16, 4, frame);
        for (let k = -8; k <= 6; k++) puff(x + k, my, k > 3 ? 1 : 2, k > 3 ? 0x8ba44c : 0x2c3818);
      }

      // The blast: a flash, ragged flame, clods and a great heap of smoke.
      const since = frame - HIT, [bx, by] = [tx - 10, my];
      if (since >= 2 && since < 16) {
        for (const [k, [dx, dy, r]] of [[-24, -8, 12], [-6, -22, 15], [16, -14, 13], [2, 4, 11], [-30, 10, 8], [28, 6, 9]].entries()) {
          const grow = Math.min(since, 8) / 8;
          cloud(bx + dx * (0.6 + grow), by + dy * (0.6 + grow) - since * 1.5, Math.round(r * (0.6 + grow * 0.5)) - (since > 11 ? 3 : 0),
            k & 1 ? 0x4a4036 : 0x655c50, since > 7, k + 20);
        }
      }

      // The "!" is knocked off the title and bounces away to the left.
      if (frame >= HIT && frame < REST) {
        const [x, y, turn] = bounce(frame);
        stamped(mark[turn], x, y);
      } else if (frame >= REST && frame < GRAB) stamped(mark[6], ...lying);

      // The tan man, blown off his base and out over the border.
      if (frame >= HIT && frame < GONE) {
        const k = (frame - HIT + 1) / (GONE - HIT);
        stamped(spins[frame % 8], cx + k * (off - cx), cy - Math.sin(k * Math.PI * 0.8) * 75 + k * 16);
      }

      if (since >= 0 && since < 3) {
        if (since === 0) puff(bx, by, 26, 0xfff4ac);
        for (let k = 0; k < 10; k++) {
          const angle = (k / 10) * Math.PI * 2 + hash(k, 3) * 0.4;
          fire(bx, by, angle, (since ? 30 : 46) * (0.7 + hash(k, since) * 0.6), 8 - since * 2, k);
        }
        if (since) for (const [dx, dy] of [[-18, -8], [14, -14], [0, 6]]) for (const [x, y, color] of blast) dot(bx + dx + x, by + dy + y - since * 4, color);
      }
      if (since >= 0 && since < 14) {
        for (let k = 0; k < 22; k++) {
          const vx = (hash(k, 11) - 0.5) * 14, vy = -(3 + hash(k, 13) * 8), t = since + 1;
          const x = bx + vx * t, y = Math.min(ty + 6, by + vy * t + 0.75 * t * t);
          puff(x, y, k % 3 ? 1 : 2, [0x6c573a, 0x3b2a1a, 0x70943a, 0xffb414][k % 4]);
        }
      }

      // Back he crawls to the "!", and gets up with it.
      if (frame >= CRAWL && frame < GRAB) {
        const k = (frame - CRAWL + 1) / (GRAB - CRAWL), x = near + k * (start - near);
        stamped(crawl, x, ty - (frame & 2) / 2);
        if (frame & 1) puff(x + 40, ty + 2, 3, 0x9b9276, true);
      } else if (frame >= GRAB && frame < RISE) {
        const k = (frame - GRAB + 1) / (RISE - GRAB);
        stamped(kneel, start, ty);
        stamped(mark[6], lying[0] + (start - 20 - lying[0]) * k, lying[1] - 30 * k);
      } else if (frame >= RISE && frame < PUT) {
        const k = Math.max(0, (frame - CARRY + 1) / (PUT - CARRY)), x = start + k * (hx - start);
        stamped(k && k < 1 ? carry[going][step] : hoist[going], x, ty);
        stamped(mark[6], ...held(x, going));
      } else if (frame >= PUT && frame < PLACED) {
        // Up and into place, coming upright as it goes.
        const k = (frame - PUT + 1) / (PLACED - PUT), from = held(hx, going);
        stamped(hoist[going], hx, ty);
        stamped(mark[[6, 7, 0, 0][Math.min(3, Math.floor(k * 4))]], from[0] + (hx - from[0]) * k,
          from[1] + (hy - from[1]) * k - Math.sin(k * Math.PI) * 12);
      } else if (frame >= PLACED && frame < BACK) {
        const k = (frame - PLACED + 1) / (BACK - PLACED);
        stamped(walk[coming][step], hx + k * (tx - hx), ty);
      } else if (frame >= BACK && frame < HOME) stamped(walk[6][0], tx, ty);
      if (frame >= PLACED && frame < PLACED + 5) {
        const reach = 9 - (frame - PLACED) * 2;
        for (let k = -reach; k <= reach; k++) {
          dot(hx + 6 + k, hy - 24, 0xffffff);
          dot(hx + 6, hy - 24 + k, 0xffffff);
        }
      }

      // The whole picture jumps with the blast, a whole pixel at a time.
      const [jx, jy] = [[6, 4], [-6, -3], [4, -4], [-3, 3], [2, -1]][since] || [0, 0];
      if (!jx && !jy) return picture;
      shaken.data.fill(0);
      for (let y = Math.max(0, jy); y < Math.min(tall, tall + jy); y++) {
        const from = ((y - jy) * wide + Math.max(0, -jx)) * 4, long = (wide - Math.abs(jx)) * 4;
        shaken.data.set(data.subarray(from, from + long), (y * wide + Math.max(0, jx)) * 4);
      }
      return shaken;
    };

    let shown = -1, from = null;
    const step = (now) => {
      from = from ?? now;
      const frame = Math.floor(((now - from) * RATE) / 1000);
      if (frame >= END) {
        ctx.putImageData(base, 0, 0);
        done();
        return;
      }
      if (frame !== shown) {
        // Every sound the frames passed over, should the phone be slow.
        for (let k = shown + 1; k <= frame; k++) if (HEARD[k]) hear(HEARD[k]);
        shown = frame;
        ctx.putImageData(show(frame), 0, 0);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // A phone held upright, tall enough to spare the height, has the tall
  // arrangement while the game loads and on the main menu.
  const UPRIGHT = root.matchMedia('(orientation: portrait) and (min-width: 374px) and (max-width: 599px) and (min-height: 640px)');

  // Paints the picture of this hour baked by tools/bake.py, at once, for the
  // splash shown while the game loads. A colour of -1 is clear. Without `art`
  // it paints what it was last given; without `layout`, the screen's own.
  let baked = null;
  function splash(canvas, art, layout = UPRIGHT.matches ? 'tall' : 'wide') {
    if (art) baked = art[DEFAULT];
    const { palette, pixels } = baked[layout], bytes = atob(pixels), { W: w, H: h } = LAYOUTS[layout];
    canvas.width = w;
    canvas.height = h;
    canvas.dataset.layout = layout;
    const ctx = canvas.getContext('2d'), picture = ctx.createImageData(w, h);
    for (let i = 0; i < bytes.length; i++) {
      const color = palette[bytes.charCodeAt(i)];
      if (color >= 0) picture.data.set([color >> 16, (color >> 8) & 255, color & 255, 255], i * 4);
    }
    ctx.putImageData(picture, 0, 0);
  }

  root.Logo = { draw, splash, tumble, play, upright: UPRIGHT, styles: STYLES, DEFAULT, bangs: BANGS, DEFAULT_BANG, glyphs: GLYPHS };
})(window);
