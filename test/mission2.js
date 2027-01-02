// Campaign mission 2, the vegetable garden, as numbers: where everything stands.
// Rules only; the rules (levels.js, gametoy.js) and the art (bedart.js) both go
// by these. Positions are tiles from the map's north-west corner. Load after
// mission1.js.
(function (root) {
  const W = 88, H = 64;
  const FENCE = root.Mission1.FENCE, TOP = root.Mission1.TOP;

  // The raised bed: planks round it, [x0, x1] by [z0, z1]. The ways through are
  // where a garden fork leans on the west planks and men walk up it and over,
  // and where a length of the south ones has rotted clean away.
  const BED = { x0: 17, x1: 78, z0: 9, z1: 50 };
  const FORK_WAY = [22, 24], ROT = [57, 61]; // [from, up to)
  const inBed = (px, pz) => px > BED.x0 && px < BED.x1 + 1 && pz > BED.z0 && pz < BED.z1 + 1;
  const PLANKS = [];
  for (let x = BED.x0; x <= BED.x1; x++) {
    PLANKS.push([x, BED.z0]);
    if (x < ROT[0] || x >= ROT[1]) PLANKS.push([x, BED.z1]);
  }
  for (let z = BED.z0 + 1; z < BED.z1; z++) {
    if (z < FORK_WAY[0] || z >= FORK_WAY[1]) PLANKS.push([BED.x0, z]);
    PLANKS.push([BED.x1, z]);
  }
  // The fork, from its grip on the lawn over the plank to its heel in the bed,
  // [x, height]; `top` is where it crosses the plank.
  const FORK = { z: 23, grip: [13, 0.35], heel: [19, 2.15], top: [17.5, 1.7] };

  // The trodden ways on the lawn: from the start up to the fork, and from the
  // rotted gap to the rain barrel.
  const WAYS = [[[9, 21], [11, 23], [12.5, 23]], [[59, 51], [59, 57], [68, 57]]];
  const along = (points, px, pz) => Math.min(...points.slice(1).map((b, k) => {
    const a = points[k], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
  }));
  const path = (px, pz) => !inBed(px, pz) && WAYS.some((way) => along(way, px, pz) < 1);
  const ground = (px, pz) => (pz > TOP && path(px, pz) ? ':' : '.');

  // The rows, each `count` plants spread evenly from beside its label to the far
  // plank, but for those that never came up, by their place in the row:
  // [kind, z, count, missing, wide, deep]. The plants are to scale with a 5 cm
  // man, if a little small.
  const FIRST = 20;
  const ROWS = [
    ['carrot', 15, 15, [4, 8, 12, 13], 2, 2],
    ['cabbage', 20, 8, [3], 5, 3],
    ['corn', 30, 20, [7, 12, 14], 1, 1],
    ['lettuce', 34, 8, [4], 5, 4],
    ['pumpkin', 39, 5, [1], 8, 5],
    ['onion', 46, 15, [4], 2, 2],
  ];
  const spot = (k, count, wide) => FIRST + Math.round((k * (BED.x1 - wide - FIRST)) / (count - 1));
  // Where the corn stops for the magazine: lying open and face down like a ^,
  // it is walked through from end to end. Its two covers are walls.
  const MAGAZINE = { x: 51.5, z: 28.5, walls: [47, 55], from: 24, to: 33 };
  // Tomatoes on trellises along the back: [x from, up to), on row 11.
  const TRELLIS = { z: 11, runs: [[20, 27], [30, 37], [40, 47], [50, 57], [60, 67], [70, 78]] };
  // A label at the head of each row says what grows there: [kind, x, z], the
  // tile it stands in.
  const STAKES = [...ROWS.map(([kind, z, , , , deep]) => [kind, 18, z + Math.floor(deep / 2)]), ['tomato', 18, 11]];

  const inside = (x, [from, upTo]) => x >= from && x < upTo;
  // Every plant, [kind, x, z, wide, deep], by its north-west tile.
  const PLANTS = ROWS.flatMap(([kind, z, count, missing, wide, deep]) => {
    const row = [];
    for (let k = 0; k < count; k++) {
      const x = spot(k, count, wide);
      const behindMagazine = inside(x, [MAGAZINE.walls[0], MAGAZINE.walls[1] + 1]) && z >= MAGAZINE.from && z < MAGAZINE.to;
      if (!missing.includes(k) && !behindMagazine) row.push([kind, x, z, wide, deep]);
    }
    return row;
  });
  // Two carrots were pulled up, and lie where they grew; two more are gone from
  // where the GameToy was put down.
  const PULLED = [4, 8].map((k) => [spot(k, ROWS[0][2], ROWS[0][4]), ROWS[0][1]]);
  // The brother's dog left his bone on the lawn: where its middle lies, and which
  // way (radians, turning from east toward north).
  const BONE = { x: 8, z: 34, turn: 0.6 };
  const BONE_CELLS = [...new Set([-3, -2, -1, 0, 1, 2, 3].map((d) => {
    const x = Math.floor(BONE.x + Math.cos(BONE.turn) * d), z = Math.floor(BONE.z - Math.sin(BONE.turn) * d);
    return z * W + x;
  }))];
  // The tall ones block sight.
  const TALL = ['corn', 'pumpkin'];
  const prop = (x, z, type, wide = 1, deep = 1) => [type, x, z, wide, deep];
  const PROPS = [
    ...PLANKS.map(([x, z]) => prop(x, z, 'plank')),
    ...BONE_CELLS.map((i) => prop(i % W, Math.floor(i / W), 'plank')),
    ...PLANTS.map(([kind, x, z, wide, deep]) => prop(x, z, TALL.includes(kind) ? 'stalk' : 'veg', wide, deep)),
    ...STAKES.map(([, x, z]) => prop(x, z, 'veg')),
    ...TRELLIS.runs.map(([from, upTo]) => prop(from, TRELLIS.z, 'stalk', upTo - from)),
    ...MAGAZINE.walls.map((x) => prop(x, MAGAZINE.from, 'stalk', 1, MAGAZINE.to - MAGAZINE.from)),
  ];

  // Other things, [kind, x, z] by their middles.
  const THINGS = [
    ['gnome', 36.5, 41.5], ['pot', 84, 42], ['sunflower', 81.5, 16], ['trowel', 40, 13],
    ['dandelion', 11.5, 40.5], ['dandelion', 50.5, 60], ['dandelion', 31, 58],
    // A bag of compost and the things left round it, on the front lawn.
    ['compost', 17.5, 59.5],
  ];
  // The broken kite of mission 1 over the dog house, mostly off the west edge.
  const DEN = { x: -2, z: 14, shut: [0, 9, 9, 19] };
  // A half barrel catching rain, and the plank leaned on its rim that the GameToy
  // goes up.
  const BARREL = { x: 81, z: 57, r: 6, high: 5 };
  const RAMP = { foot: [68.5, 57], top: [75.4, 57], high: 5.6, wide: 2.8 };
  const SOLID = { gnome: [5, 3], pot: [6, 5], compost: [8, 8] };

  function shut() {
    const into = new Set();
    for (let i = 0; i < TOP * W; i++) into.add(i);
    const block = (x0, z0, x1, z1) => {
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) into.add(z * W + x);
    };
    for (const [kind, x, z] of THINGS) {
      if (!SOLID[kind]) continue;
      const [wide, deep] = SOLID[kind];
      block(Math.round(x - wide / 2), Math.round(z - deep / 2), Math.round(x + wide / 2), Math.round(z + deep / 2));
    }
    block(...DEN.shut);
    block(Math.round(BARREL.x - BARREL.r), Math.round(BARREL.z - BARREL.r), Math.round(BARREL.x + BARREL.r), Math.round(BARREL.z + BARREL.r));
    block(Math.round(RAMP.foot[0] + 1.5), Math.round(RAMP.foot[1] - 1), Math.round(BARREL.x - BARREL.r), Math.round(RAMP.foot[1] + 1));
    return [...into];
  }
  // Those that hide men from the player.
  const HIDERS = ['carrot', 'cabbage', 'corn', 'lettuce', 'pumpkin', 'onion', 'stake', 'trellis', 'magazine', 'barrel',
    'gnome', 'pot', 'sunflower', 'dandelion', 'den', 'compost'];

  const START = { x: 11, z: 20 };
  // The leader and six riflemen in the wedge.
  const PATROL = [['leader', START.x, START.z],
    ...root.Mission1.WEDGE.slice(0, 6).map(([back, side]) => ['rifle', START.x - back, START.z - side])];
  // The brother's GameToy, lying under the tomatoes, and which way it lies.
  const TOY = { x: 71.5, z: 13.5, heading: 1.35 };
  // Where the carriers head for, at the foot of the plank.
  const HOME = RAMP.foot;
  // The tan army, by where it is posted. Those lying in wait stay hidden behind
  // the corn, the pumpkins and the trellises until they fire.
  const TAN = {
    gate: [[30.5, 18.5], [29.5, 25.5]],
    ambush: [[38.5, 26.5], [57.5, 26.5], [31.5, 38.5], [51.5, 45.5], [58.5, 13.5]],
    guard: [[66.5, 13.5], [75.5, 18.5], [69.5, 18.5]],
  };
  // Who comes once the GameToy is lifted, and who ten seconds after.
  const CHASE = [[76.5, 25.5]];
  const CUT_OFF = [[36.5, 59.5], [48.5, 56.5]];

  root.Mission2 = {
    W, H, FENCE, TOP, BED, FORK_WAY, FORK, ROT, inBed, path, ground, ROWS, PLANKS, PLANTS, PULLED, TALL, MAGAZINE, TRELLIS,
    STAKES, PROPS, THINGS, BONE, SOLID, DEN, BARREL, RAMP, HIDERS, shut, START, PATROL, TOY, HOME, TAN, CHASE, CUT_OFF,
  };
})(typeof window !== 'undefined' ? window : globalThis);
