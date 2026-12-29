// The backyard: a toy's-eye garden where everyday things are giants. Rules only,
// like sim.js, which calls on this for a map whose theme is 'yard'.
(function (root) {
  const Sim = root.Sim;
  const { W, H, GRASS, DIRT, WATER, SAND, PATIO, FOOTPRINT, seeded, idx } = Sim;

  // The hose from beyond the edge of the lawn to the sprinkler, its slack lying in
  // two loose loops on the way, `y` high so that each loop lies over the last. It
  // is worked in (u, v) about the sprinkler: v runs from the edge to it, and the
  // loops lie toward -u. Of the ways it could lie, this takes the first that keeps
  // out of the pool, sandbox and patio, or else the one that strays into them least.
  function hosepipe(sprinkler, edge, found, [along, size, side]) {
    const toward = Math.sign(sprinkler.z - edge), reach = Math.abs(sprinkler.z - edge);
    const R = 1.2 + size * 0.2; // of the loops
    const { pool, sandbox, patio } = found;
    const wide = pool && { ...pool, rx: pool.rx + 0.3, rz: pool.rz + 0.3 };
    let best = null, least = Infinity;
    for (const turn of side < 0 ? [-1, 1] : [1, -1]) {
      // The loops may also lie further back from the sprinkler, where there is room.
      for (const back of [0, 2.5, 5].filter((b) => !b || 2 * R + 1.4 + b < reach)) {
        const path = [];
        const add = (u, v, y = 0.11) => path.push({ x: sprinkler.x + turn * u, y, z: sprinkler.z + toward * v });
        const curve = (a, b, c, d, steps, from, to) => {
          for (let n = 1; n <= steps; n++) {
            const t = n / steps, s = 1 - t;
            const at = (k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k];
            add(at(0), at(1), from + (to - from) * t);
          }
        };
        const cv = -R - 1.4 - back, cu = -R - 1.6 - back / 2;
        const room = reach + cv; // from the edge to where the loops begin
        // No two loops are the same size or lie quite on top of each other.
        const loop = (a) => {
          const r = R * (1 + 0.18 * Math.sin(a * 0.6 + size * 4)), over = a / (Math.PI * 2);
          return [cu - r * Math.cos(a) + 0.7 * over * Math.sin(size * 3 + 1),
            cv + r * 0.82 * Math.sin(a) - 0.2 * over * over];
        };
        const [first] = loop(0);
        // It wanders sideways only as far as there is room to do so gently.
        const start = first + turn * (along / 2) * Math.min(1, (room / 10) ** 2);
        add(start, -reach);
        curve([start, -reach], [start, -reach + room / 2], [first, cv - room / 2], [first, cv], 24, 0.11, 0.11);
        const turns = 2.25 * Math.PI * 2;
        for (let n = 1; n <= 40; n++) add(...loop((n / 40) * turns), 0.11 + (0.16 * n) / 40);
        const [u, v] = loop(turns);
        curve([u, v], [u * 0.45, v], [0, v * 0.45], [0, 0], 12, 0.27, 0.11);
        const strayed = path.reduce((sum, p) => sum + (inPool(wide, p.x, p.z) ? 100 : 0)
          + (inRect(sandbox, p.x, p.z) || inRect(patio, p.x, p.z) ? 1 : 0), 0);
        if (strayed < least) [best, least] = [path, strayed];
      }
    }
    return best;
  }

  // Where the big things lie. A map's number gives the same yard every time, for
  // the rules and for the picture of the ground alike.
  function layout(seed, legacy = false) {
    const rand = seeded(seed ^ 0x2545f491);
    const between = (a, b) => a + rand() * (b - a);
    const whole = (a, b) => Math.floor(between(a, b + 1));
    const width = legacy ? 44 : W, height = legacy ? 32 : H;
    const start = { x: legacy ? 6.5 : 15.5, z: whole(legacy ? 9 : 14, legacy ? 22 : 49) + 0.5 };
    const camp = { x: whole(legacy ? 34 : 72, legacy ? 36 : 78) + 0.5,
      z: Math.min(legacy ? 23 : 52, Math.max(8, height - Math.floor(start.z) + whole(-4, 4))) + 0.5 };
    // Two of the three large features, one to the north of the way and one to the south.
    const kinds = ['pool', 'sandbox', 'patio'];
    kinds.splice(Math.floor(rand() * 3), 1);
    if (rand() < 0.5) kinds.reverse();
    const found = {};
    kinds.forEach((kind, n) => {
      const x = whole(legacy ? 17 : 35, legacy ? 26 : 53), z = n
        ? whole(legacy ? 22 : 45, legacy ? 24 : 50) : whole(legacy ? 7 : 12, legacy ? 9 : 17);
      if (kind === 'pool') found.pool = { x, z, rx: between(3.6, 4.6), rz: between(2.8, 3.4) };
      else {
        const w = whole(8, 10), d = whole(6, 8);
        found[kind] = { x: x - (w >> 1), z: z - (d >> 1), w, d };
      }
    });
    // A worn path from the patrol to the camp, between the two.
    const bend = { x: whole(legacy ? 19 : 38, legacy ? 24 : 49), z: whole(legacy ? 14 : 27, legacy ? 17 : 36) };
    const way = [{ x: -1, z: start.z }, start, bend, camp, { x: width + 1, z: camp.z }];
    const path = (x, z) => way.some((b, i) => {
      if (!i) return false;
      const a = way[i - 1], dx = b.x - a.x, dz = b.z - a.z, px = x + 0.5 - a.x, pz = z + 0.5 - a.z;
      const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(px - dx * t, pz - dz * t) < 0.9;
    });
    // A sprinkler on the lawn, fed by a hose from beyond the edge.
    const sprinkler = { x: whole(legacy ? 12 : 28, legacy ? 30 : 63) + 0.5,
      z: (rand() < 0.5 ? whole(3, legacy ? 11 : 22) : whole(legacy ? 20 : 41, legacy ? 28 : 60)) + 0.5 };
    const edge = sprinkler.z < height / 2 ? -1 : height + 1;
    // Five draws, as the first hose made, so that what comes after stays put.
    const along = between(-12, 12);
    between(-6, 6);
    between(-2, 2);
    const side = between(-3, 3), size = between(1, 3);
    const hose = hosepipe(sprinkler, edge, found, [along, size, side]);
    // Garden tools left lying on the grass; men walk over them.
    const tools = ['trowel', 'rake'].filter(() => rand() < 0.65)
      .map((kind) => ({ kind, x: between(legacy ? 9 : 22, legacy ? 33 : 68), z: between(4, height - 4), yaw: between(0, Math.PI * 2) }));
    return { start, camp, path, sprinkler, hose, tools, ...found };
  }

  const inPool = (pool, x, z) => !!pool && ((x - pool.x) / pool.rx) ** 2 + ((z - pool.z) / pool.rz) ** 2 < 1;
  const inRect = (r, x, z) => !!r && x > r.x && z > r.z && x < r.x + r.w && z < r.z + r.d;

  function terrain(seed, legacy = false) {
    const map = layout(seed, legacy), t = new Uint8Array(W * H);
    const patches = seeded(seed ^ 0x1b873593);
    const bare = Array.from({ length: legacy ? 5 : 20 }, () => ({ x: patches() * (legacy ? 44 : W), z: patches() * (legacy ? 32 : H), r: 1 + patches() * 1.8 }));
    for (let z = 0; z < H; z++) {
      for (let x = 0; x < W; x++) {
        if (legacy && (x >= 44 || z >= 32)) continue;
        const cx = x + 0.5, cz = z + 0.5;
        t[z * W + x] = inPool(map.pool, cx, cz) ? WATER : inRect(map.sandbox, cx, cz) ? SAND
          : inRect(map.patio, cx, cz) ? PATIO
            : map.path(x, z) || bare.some((p) => Math.hypot(cx - p.x, cz - p.z) < p.r) ? DIRT : GRASS;
      }
    }
    return t;
  }

  // Fills an empty yard with its scenery. Returns where the soldiers belong.
  function furnish(state, rand) {
    const map = layout(state.seed), { start, camp } = map;
    const pick = (a, b) => a + Math.floor(rand() * (b - a + 1));
    const coin = () => rand() < 0.5;
    const open = (x, z) => x >= 0 && z >= 0 && x < W && z < H && state.terrain[z * W + x] !== WATER && !state.props[z * W + x]
      && (Math.abs(x + 0.5 - start.x) > 12 || Math.abs(z + 0.5 - start.z) > 12)
      && Math.hypot(x + 0.5 - map.sprinkler.x, z + 0.5 - map.sprinkler.z) > 1.2;
    const put = (x, z, type) => {
      // Flowers only take root in grass or soil.
      if (open(x, z) && (type !== 'flower' || state.terrain[z * W + x] <= DIRT)) state.props[z * W + x] = type;
    };

    // Tries spots round (cx, cz) until a big thing fits with a clear tile all round.
    // Returns its cells, or nothing if it found no room.
    function raise(type, cx, cz, spread) {
      const [w, d] = FOOTPRINT[type];
      for (let n = 0; n < 60; n++) {
        const x = pick(cx - spread, cx + spread) - (w >> 1), z = pick(cz - spread, cz + spread) - (d >> 1);
        let free = true;
        for (let dz = -1; dz <= d; dz++) {
          for (let dx = -1; dx <= w; dx++) free = free && open(x + dx, z + dz);
        }
        if (!free) continue;
        const cells = [];
        for (let dz = 0; dz < d; dz++) {
          for (let dx = 0; dx < w; dx++) cells.push((z + dz) * W + x + dx);
        }
        cells.forEach((i, k) => { state.props[i] = k ? 'part' : type; });
        return cells;
      }
      return null;
    }
    // A straight row of `type`, `across` the map or down it.
    const row = (x, z, length, across, type) => {
      for (let k = 0; k < length; k++) put(x + (across ? k : 0), z + (across ? 0 : k), type);
    };

    state.props[idx(map.sprinkler.x, map.sprinkler.z)] = 'sprinkler';

    // The tan camp: the doghouse, perhaps a toy log hut, pots and lawn edging.
    const cx = Math.floor(camp.x), cz = Math.floor(camp.z);
    raise('doghouse', cx + 3, cz, 4);
    if (coin()) raise(coin() ? 'hut' : 'hut_side', cx + 1, cz, 7);
    for (const dz of [-7, -1, 5]) row(cx - pick(5, 7), cz + dz + pick(-1, 1), pick(3, 4), false, 'fence');
    for (const dz of [-3, 4]) row(cx - pick(2, 3), cz + dz, pick(2, 3), coin(), 'brick');

    // Big things strewn about. Three are flower pots, two of them at the camp;
    // where more big cover goes, toy blocks are stacked.
    for (let n = pick(7, 10); n > 0; n--) {
      const cells = raise('pot', n < 3 ? cx - 1 : pick(28, 68), pick(4, H - 5), 4);
      if (n > 3 && cells) cells.forEach((i) => { state.props[i] = 'block'; });
    }
    for (let n = pick(1, 4); n > 0; n--) raise('ball', pick(28, 68), pick(5, H - 6), 4);
    if (coin()) raise('can', pick(28, 68), pick(5, H - 6), 5);
    // Flower beds along the top and bottom of the lawn.
    for (const z of [pick(1, 3), pick(H - 5, H - 3)]) {
      const x = pick(20, 68), w = pick(5, 8);
      for (let dx = 0; dx < w; dx++) {
        for (let dz = 0; dz < 2; dz++) {
          if (!open(x + dx, z + dz) || state.terrain[(z + dz) * W + x + dx] !== GRASS) continue;
          state.terrain[(z + dz) * W + x + dx] = DIRT;
          if (rand() < 0.6) state.props[(z + dz) * W + x + dx] = 'flower';
        }
      }
    }
    // Cover along the way: bricks, toy blocks and crayons ('marble').
    for (let n = 0; n < 14; n++) row(pick(27, 68), pick(3, H - 6), pick(2, 3), coin(), 'brick');
    for (let n = 0; n < 14; n++) {
      const x = pick(27, 68), z = pick(3, H - 5);
      put(x, z, 'block');
      if (coin()) put(x + 1, z, 'block');
      if (coin()) put(x + pick(0, 1), z + 1, 'block');
    }
    for (let n = 0; n < 12; n++) {
      const x = pick(27, 68), z = pick(3, H - 4);
      put(x, z, 'marble');
      if (coin()) put(x + pick(-1, 1), z + pick(1, 2), 'marble');
    }
    for (let n = 0; n < 7; n++) {
      const x = pick(1, W - 3), z = coin() ? pick(1, 6) : pick(H - 8, H - 3);
      for (let k = pick(2, 5); k > 0; k--) put(x + pick(-1, 1), z + pick(-1, 1), 'flower');
    }
    // Flowers are tall: pull up any that would hide a door.
    state.props.forEach((type, i) => {
      if (type !== 'doghouse' && type !== 'hut' && type !== 'hut_side') return;
      const [w, d] = FOOTPRINT[type];
      for (let z = Math.floor(i / W) + d; z < Math.min(H, Math.floor(i / W) + d + 3); z++) {
        for (let x = Math.max(0, (i % W) - 1); x <= Math.min(W - 1, (i % W) + w); x++) {
          if (state.props[z * W + x] === 'flower') state.props[z * W + x] = null;
        }
      }
    });

    // The picket watches from the middle of the yard.
    const feature = map.patio || map.sandbox;
    const picket = () => (feature ? { x: feature.x + feature.w / 2 + 1, z: feature.z + feature.d / 2 }
      : { x: map.pool.x + map.pool.rx + 2, z: map.pool.z });
    return { start, camp, picket, woodpile: !!map.pool };
  }

  Object.assign(root.Kinds.SETTINGS.yard, { terrain, furnish, layout });
  root.Yard = { layout, terrain, furnish };
})(typeof window !== 'undefined' ? window : globalThis);
