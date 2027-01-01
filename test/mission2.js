// Campaign mission 2, Mom's flower bed, as numbers: where everything stands.
// Rules only; the rules (levels.js) and the art (bedart.js) both go by these.
// Positions are tiles from the map's north-west corner. Load after mission1.js.
(function (root) {
  const W = 88, H = 64;
  const FENCE = root.Mission1.FENCE, TOP = root.Mission1.TOP;
  // The bed of dark mulch, its edge wandering.
  const inBed = (px, pz) => px > 20 + Math.sin(pz / 5) * 1.6 && px < 85 && pz > FENCE && pz < 49 + Math.sin(px / 6) * 1.8;

  // The trodden ways: in by the gap in the west to their flag, and another out
  // by the gap in the south.
  const IN = [[9, 54], [14, 45], [23, 40.5], [34, 37], [41, 27], [54, 25], [63, 16], [74, 12]];
  const OUT = [[74, 14], [70, 26], [66, 40], [54, 48], [52, 55], [30, 57], [11, 55]];
  const along = (points, px, pz) => Math.min(...points.slice(1).map((b, k) => {
    const a = points[k], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
  }));
  const path = (px, pz) => along(IN, px, pz) < 1.1 || along(OUT, px, pz) < 0.9;
  const ground = (px, pz) => (pz > TOP && path(px, pz) ? ':' : '.');

  // Mom's ring of slate stones, but for its two gaps: cover to shoot over.
  const gap = (x, z) => (x < 30 && z >= 37 && z <= 43) || (z > 40 && x >= 50 && x <= 57);
  const STONES = [];
  for (let z = TOP; z < H; z++) {
    for (let x = 14; x < 87; x++) {
      const px = x + 0.5, pz = z + 0.5;
      if (inBed(px, pz) && (!inBed(px - 1, pz) || !inBed(px + 1, pz) || !inBed(px, pz + 1)) && !gap(x, z)) STONES.push(['edging', x, z]);
    }
  }

  // [kind, x, z], by its middle.
  const THINGS = [
    ['hosta', 34, 32], ['hosta', 46, 19], ['hosta', 64, 21], ['hosta', 70, 32], ['hosta', 57, 42], ['hosta', 29, 21],
    ['tulips', 27.5, 13], ['tulips', 31.5, 15], ['tulips', 53.5, 10], ['tulips', 57.5, 11], ['tulips', 38.5, 45],
    ['tulips', 42.5, 46], ['tulips', 79.5, 31], ['tulips', 77.5, 35], ['tulips', 48.5, 34], ['tulips', 34.5, 23],
    ['asters', 25.5, 31], ['asters', 38.5, 10], ['asters', 49.5, 41], ['asters', 61.5, 36], ['asters', 74.5, 43],
    ['asters', 25.5, 46], ['asters', 53.5, 18], ['asters', 81.5, 21],
    ['sunflower', 76, 9], ['gnome', 57.5, 30], ['packet', 23.5, 23.5], ['trowel', 40, 14], ['pot', 81, 44],
    ['dandelion', 11.5, 21.5], ['dandelion', 61.5, 59], ['dandelion', 43.5, 55],
  ];
  // Solid things, [wide, deep] in tiles: their cells are shut.
  const SOLID = { gnome: [3, 2], pot: [6, 5] };
  // Those that hide men from the player: the flowers and leaves are walked
  // through, as mission 1's dandelions are.
  const HIDERS = ['hosta', 'tulips', 'asters', 'sunflower', 'gnome', 'pot', 'dandelion'];

  function shut() {
    const into = new Set();
    for (let i = 0; i < TOP * W; i++) into.add(i);
    for (const [kind, x, z] of THINGS) {
      if (!SOLID[kind]) continue;
      const [wide, deep] = SOLID[kind];
      for (let dz = Math.round(z - deep / 2); dz < Math.round(z + deep / 2); dz++) {
        for (let dx = Math.round(x - wide / 2); dx < Math.round(x + wide / 2); dx++) into.add(dz * W + dx);
      }
    }
    return [...into];
  }

  const START = { x: 10.5, z: 53 };
  // The leader and six riflemen in the wedge.
  const PATROL = [['leader', START.x, START.z],
    ...root.Mission1.WEDGE.slice(0, 6).map(([back, side]) => ['rifle', START.x - back, START.z - side])];
  const FLAG = [74.5, 12.5];
  // The tan army, by where it is posted. Those lying in wait are hidden behind
  // leaves and the gnome until they fire.
  const TAN = {
    gate: [[27.5, 39], [28.5, 43]],
    ambush: [[32.8, 30.2], [35.6, 30.4], [45, 17.4], [47.4, 17.6], [56.6, 27.8], [59, 27.6]],
    guard: [[72, 11], [77, 14], [70, 10], [81, 12]],
  };
  // Who comes once the flag is taken, and from where.
  const CHASE = [[84, 22], [84, 26], [84, 30], [62, 9]];
  const CUT_OFF = [[50, 58], [56, 58], [22, 58]];

  root.Mission2 = { W, H, FENCE, TOP, inBed, path, ground, STONES, THINGS, SOLID, HIDERS, shut, START, PATROL, FLAG, TAN, CHASE, CUT_OFF };
})(typeof window !== 'undefined' ? window : globalThis);
