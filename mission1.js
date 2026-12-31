// Campaign mission 1's yard, as numbers: where everything stands, which cells are
// shut, the fork and the watering can. Rules only; the rules (levels.js,
// ladder.js) and the art (yardart.js) both go by these. Positions are tiles from
// the map's north-west corner.
(function (root) {
  const W = 88, H = 64; // as big as today's maps
  const FENCE = 6, TOP = 8; // the row the fence stands on; nothing goes north of TOP
  const box = { x: 4, z: 42, w: 22, d: 15 }, patio = { x: 4, z: 9, w: 20, d: 12 }, pool = { x: 33, z: 25, rx: 10, rz: 7 };
  // The watering can's middle, and the first of the cells the lying fork is drawn
  // over: beyond the can from where the patrol sets out, so it is found after.
  const CAN = { x: 13, z: 16 }, FORK = { x: 28, z: 13 };
  // The dog house, thrown over with the broken kite: its doorway is the goal.
  // It and the kite are mirrored from how they are modelled, so that the flap
  // hangs on the far side from the way in.
  const DEN = { x: 74, z: 14 }, DOOR = { x: 74, z: 19.5 };
  // The tan army, by where it is posted. The ambush waits behind the watering can
  // and the dandelion north of the sandbox, out of sight until it fires.
  const TAN = {
    sandbox: [[24.8, 47], [24.8, 52]],
    harass: [[7.5, 20.5]], // shooting at the men in the can
    ambush: [[15.5, 10.5], [10.25, 32.75]],
    ball: [[40.5, 39.4], [41.5, 45.6], [48, 46], [44, 43.5]],
    den: [[72, 23.5], [62.5, 23.5], [82.5, 30.5], [70, 30.5]],
  };
  // Three run out of the dog house once one of ours comes this near its door.
  const AMBUSH = { near: 12, men: [[72.5, 19], [75.5, 19], [74, 19]] };
  // The squad's wedge: each man's place as [behind, to the side] of the leader.
  // Most go ahead of him, so that he is not the first the tan see.
  const WEDGE = [[-1.2, -0.8], [-1.2, 0.8], [-0.2, -1.6], [-0.2, 1.6], [-2.2, 0], [0.9, -0.9], [0.9, 0.9]];
  // The squad in its wedge behind (x, z), facing east, the leader first: how a
  // campaign battle starts, so that nobody shuffles about as it moves off.
  const formed = (x, z) => [['leader', x, z], ...WEDGE.slice(0, 4).map(([back, side]) => ['rifle', x - back, z - side])];
  const START = { x: 9.6, z: 49.5 };
  const PATROL = formed(START.x, START.z);
  // While some carry the fork, the rest keep clear of it on either side.
  const GUARDS = [[0.5, -2.2], [0.5, 2.2], [2.5, -2.2], [2.5, 2.2], [4.5, -2.2], [4.5, 2.2], [6, 0]];

  // ---------- the fork ----------
  // Carried in single file, GAP apart, with the fork BEHIND and AHEAD of the
  // leader, RESTS high. TINE is how far its tines run past the bend.
  const GAP = 2, BEHIND = 6.2, AHEAD = 3.6, RESTS = 1.95, TINE = 3, LONG = BEHIND + AHEAD;
  const MUCK = 5.5; // how deep the muck in the can stands
  const fork = { x: FORK.x + 5.5, z: FORK.z + 1 };
  const byFork = { x: fork.x, z: fork.z + 2.5 }, byCan = { x: CAN.x + 9.5, z: CAN.z + 3 };
  // Lying, askew so that its tines show apart, and pointing toward the can.
  const ASKEW = [Math.cos(0.6) * (LONG / 2), Math.sin(0.6) * (LONG / 2)];
  const LIE = { at: fork, a: [ASKEW[0], 0.36, -ASKEW[1]], b: [-ASKEW[0], 0.36, ASKEW[1]], way: [0, 1, 0] };
  // Leaned on the can, the heel on the rim and the tines reaching down inside.
  // Points are [x, height, z] about `at`; `way` is which way the tines turn.
  const LEAN = (() => {
    const RIM = 7.85, side = -0.17, rise = RIM - 0.36, run = Math.sqrt(LONG * LONG - rise * rise);
    const out = [Math.cos(side), Math.sin(side)], at = { x: CAN.x + 5, z: CAN.z + 1 };
    const spot = (far, y) => [CAN.x + out[0] * far - at.x, y, CAN.z + out[1] * far - at.z];
    return { at, a: spot(3 + run, 0.36), b: spot(3, RIM), way: [(-out[0] * rise) / LONG, -run / LONG, (-out[1] * rise) / LONG] };
  })();

  // ---------- what stands in the way ----------
  // How wide, deep and high each thing is: its cells are shut, and those behind
  // that it hides.
  const SOLID = {
    dogHouse: [20, 8, 12], wateringCan: [9, 6, 7.5], ball: [7, 5, 7], pot: [6, 5, 4.5], brickX: [6, 3, 2], brickZ: [3, 6, 2],
    block: [2, 2, 2], sprinkler: [4, 3, 2], spade: [6, 2, 5], castle: [5.5, 4, 2.5], pail: [5, 3.2, 2.4],
    cabin: [5.4, 3.6, 5], hut: [3.6, 3.6, 5], cabin_side: [3.6, 5.4, 5],
  };
  // [kind, x, z, sign], by its middle. 'den' is the kite thrown over the dog house.
  const THINGS = [
    ['dogHouse', DEN.x, DEN.z], ['den', DEN.x, DEN.z], ['wateringCan', CAN.x, CAN.z], ['ball', 47, 34], ['sprinkler', 58, 24],
    ['cabin', 28.5, 10], ['hut', 28, 38], ['cabin_side', 67, 36.5],
    ['pot', 31, 55], ['pot', 57, 40], ['pot', 76, 50], ['pot', 50, 14],
    ['brickX', 20, 34], ['brickZ', 52, 34],
    // The letters R, Y, B, E, R and G among them, scattered about the yard.
    ...[[17.5, 46.6, 'R'], [20.8, 49.6, '1'], [30, 43, 'Y'], [35, 39, '4'], [38, 48, 'B'], [47, 43, '2'], [59, 33, 'E'], [46, 23, '8'],
      [76, 38, 'R'], [68, 55, '3'], [71, 56, 'G'], [55, 19, '7']].map(([x, z, sign]) => ['block', x, z, sign]),
    ...[[9, 29], [7, 24], [33, 53], [64, 53], [79, 42], [46, 12]].map(([x, z]) => ['crayon', x, z]),
    ...[[45, 52], [49, 54], [23, 61.6], [70, 44], [10, 33], [81, 36]].map(([x, z]) => ['dandelion', x, z]),
    ['spade', 10.5, 45.5], ['trowel', 52, 58.2], ['castle', 17.6, 53], ['pail', 9.8, 54.7],
  ];
  // Low enough to see and shoot over: the bricks, the sprinkler and, being thin,
  // all round the spade. Also the dog's bowl and the den's flap.
  const LOW = ['spade', 'brickX', 'brickZ', 'sprinkler'], BOWL = [64, 18, 71, 24];
  // Those that hide whoever stands behind them: men may walk there, and are
  // shown where the thing covers them only if the player can know of them.
  const HIDERS = [['wateringCan', CAN.x, CAN.z], ['dandelion', 10, 33]];
  const hider = (kind, x, z) => HIDERS.some(([k, hx, hz]) => k === kind && hx === x && hz === z);
  // The sandbags before the den's doorway, the game's own, as runs of [kind, x,
  // z, wide, deep] by their tiles. Each run overlaps the next, so that nobody
  // slips between them, and they stop short of the way in.
  const BAGS = [['bag', 63, 24, 2, 1], ['bag', 64, 25, 4, 1], ['bag', 67, 26, 6, 1]];

  // The worn way from the sandbox to the den.
  const WAY = [[0, 50], [21, 50], [31, 47], [40, 42], [50, 37], [58, 32], [66, 29.5], [73.5, 27.5], [74, 20]];
  const fromWay = (px, pz) => Math.min(...WAY.slice(1).map((b, k) => {
    const a = WAY[k], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
  }));
  const path = (px, pz) => px > 26 && pz > 19 && fromWay(px, pz) < 0.95;
  const within = (r, px, pz) => px > r.x && px < r.x + r.w && pz > r.z && pz < r.z + r.d;
  // The pool and its fat rim are deep to the rules, so that nobody walks in.
  const inPool = (px, pz) => ((px - pool.x) / (pool.rx + 1)) ** 2 + ((pz - pool.z) / (pool.rz + 1)) ** 2 < 1;
  // The ground at (px, pz), as levels.js writes it.
  const ground = (px, pz) => (inPool(px, pz) ? 'D' : within(patio, px, pz) ? '#' : within(box, px, pz) ? '_' : path(px, pz) ? ':' : '.');

  const cells = (x0, z0, x1, z1, into) => {
    for (let z = Math.max(TOP, Math.round(z0)); z < Math.round(z1); z++) {
      for (let x = Math.round(x0); x < Math.round(x1); x++) into.add(z * W + x);
    }
    return into;
  };
  // The dog house's cells that the kite's flap hides, as it shows on the screen:
  // nobody walks there to be drawn over it.
  function underFlap() {
    const COT = Math.cos(0.9) / Math.sin(0.9), into = new Set();
    const corners = [[-11, 13.4, 6], [0, 20.7, 5.6], [-7.5, 0.4, 13]].map(([x, y, z]) => [DEN.x - x, DEN.z + z - y * COT]);
    const side = (p, a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    for (let z = TOP; z < DEN.z + 13; z++) {
      for (let x = DEN.x - 1; x < DEN.x + 12; x++) {
        const s = corners.map((a, k) => side([x + 0.5, z + 0.5], a, corners[(k + 1) % 3]));
        if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) into.add(z * W + x);
      }
    }
    return into;
  }
  // How high each thing's shut ground runs behind it: not at all where it hides.
  const backing = (kind, x, z) => (hider(kind, x, z) ? 0 : SOLID[kind][2] * 0.6);
  const footprint = ([kind, x, z], into) => {
    const [wide, deep] = SOLID[kind];
    return cells(x - wide / 2, z - deep / 2 - backing(kind, x, z), x + wide / 2, z + deep / 2, into);
  };
  const around = () => [BOWL];

  // Every cell nobody walks in: the fence and beyond, and under the big things.
  function shut() {
    const into = underFlap();
    for (let i = 0; i < TOP * W; i++) into.add(i);
    for (const thing of THINGS) if (SOLID[thing[0]]) footprint(thing, into);
    for (const [x0, z0, x1, z1] of around()) cells(x0, z0, x1, z1, into);
    return [...into];
  }

  // Of those, the ones men see and shoot across: shut only so that nobody walks
  // behind a big thing and is drawn over it, or because they are low.
  function seeOver() {
    const stands = new Set(), hides = underFlap();
    for (const [x0, z0, x1, z1] of around()) cells(x0, z0, x1, z1, hides);
    for (const [kind, x, z] of THINGS) {
      if (!SOLID[kind]) continue;
      const [wide, deep] = SOLID[kind];
      cells(x - wide / 2, z - deep / 2 - backing(kind, x, z), x + wide / 2, z - deep / 2, hides);
      cells(x - wide / 2, z - deep / 2, x + wide / 2, z + deep / 2, LOW.includes(kind) ? hides : stands);
    }
    return [...hides].filter((i) => !stands.has(i));
  }

  // Three of ours up to their boots in the muck inside the can, placed on the
  // ground where their figures show at that height.
  const stuck = () => {
    const back = (MUCK * Math.cos(0.9)) / Math.sin(0.9);
    return [[-1.2, -0.4], [1.2, -0.5], [0.1, 0.9]].map(([x, z]) => [CAN.x + x, CAN.z + z - back]);
  };

  root.Mission1 = {
    W, H, FENCE, TOP, box, patio, pool, path, CAN, FORK, DEN, DOOR, TAN, AMBUSH, PATROL, formed, WEDGE, GUARDS,
    GAP, BEHIND, AHEAD, RESTS, TINE, LONG, MUCK, ASKEW, LIE, LEAN, fork, byFork, byCan, SOLID, THINGS, BAGS, HIDERS, ground, shut, seeOver, stuck,
  };
})(typeof window !== 'undefined' ? window : globalThis);
