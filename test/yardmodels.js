// The backyard's things, built in code like the rest of the scenery: what stands
// on the lawn, what lies flat on it, and the pieces they fly apart into.
(function () {
  const PI = Math.PI;
  // Muted paints, so the figures still stand out against them.
  const LEAF = 0x46662e, STEM = 0x3c5828, PETAL = 0xb4b0a0, GOLD = 0xc08c20, RED = 0x9c2e1c, BLUE = 0x3a5a80;
  const CREAM = 0xbcae8c, CLAY = 0x8a5a40, SOIL = 0x3a2a1c, TIN = 0x78867e, WOOD = 0xa4885c;
  const STAKES = [0x6e5438, 0x5e462e, 0x7a6040], SAWN = 0x9c7c50, WIRE = 0x50585a;
  const CRAYONS = [0x8c2e22, 0x3c5a80, 0xa8781e], WRAPPER = 0x22201a; // the palette has no purple
  const BRICKS = [0x8a3e28, 0x944830, 0x7c3826], BOARDS = [0x466a96, 0x3e5e86], ROOF = [0x8a2c1c, 0x74241a];

  const kit = () => window.Models.kit;
  const shape = (geo, pos, rot, scale, color) => kit().part(geo, pos, rot, scale, color);
  const round = (r, pos, rot, scale, color) => shape(new THREE.SphereGeometry(r, 12, 9), pos, rot, scale, color);
  const slab = (w, h, d, pos, rot, color) => shape(new THREE.BoxGeometry(w, h, d), pos, rot, undefined, color);

  // The same parts, all turned `tilt` toward the camera about `at`.
  function placed(parts, at, tilt) {
    const move = new THREE.Matrix4().makeRotationX(tilt).setPosition(...at);
    return parts.map((p) => ({ ...p, matrix: move.clone().multiply(p.matrix) }));
  }

  // A sphere coloured by `paint(x, y, z)` of its unit surface.
  function painted(radius, detail, paint) {
    const geo = new THREE.SphereGeometry(radius, detail, Math.round(detail * 0.7));
    const p = geo.attributes.position, colors = [];
    for (let i = 0; i < p.count; i++) {
      const c = new THREE.Color(paint(p.getX(i) / radius, p.getY(i) / radius, p.getZ(i) / radius));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geo;
  }

  // ---------- what stands on the lawn ----------
  function flower(rnd) {
    const { rod } = kit();
    const h = 1.1 + rnd() * 0.45, lean = (rnd() - 0.5) * 0.3, parts = [...rod([0, 0, 0], [lean, h, 0], 0.065, 0.045, STEM)];
    for (const [side, y] of [[-1, 0.28], [1, 0.46]]) {
      parts.push(round(0.22, [side * 0.21, y, rnd() * 0.1], [0, rnd() - 0.5, side * 0.35], [1.35, 0.2, 0.6], LEAF));
    }
    const head = [];
    if (rnd() < 0.55) { // a daisy, face tipped toward us
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * PI * 2;
        head.push(round(0.11, [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [0, -a, 0], [1.6, 0.35, 0.65], PETAL));
      }
      head.push(round(0.12, [0, 0.04, 0], [0, 0, 0], [1, 0.6, 1], GOLD));
      parts.push(...placed(head, [lean, h, 0.02], 0.55));
    } else { // a tulip
      const colour = rnd() < 0.5 ? RED : GOLD;
      head.push(round(0.22, [0, 0.14, 0], [0, 0, 0], [1, 1.15, 1], colour));
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * PI * 2 + 0.4;
        head.push(shape(new THREE.ConeGeometry(0.1, 0.26, 8), [Math.cos(a) * 0.12, 0.37, Math.sin(a) * 0.12], [0, 0, 0], [1, 1, 1], colour));
      }
      parts.push(...placed(head, [lean, h - 0.05, 0], 0.15));
    }
    return parts;
  }

  function pot(rnd) {
    const { lathe, foliage } = kit();
    return [
      lathe([[0.001, 0], [0.54, 0], [0.6, 0.07], [0.78, 1.02], [0.9, 1.04], [0.92, 1.28], [0.8, 1.31], [0.74, 1.2]],
        [0, 0, 0], [0, 0, 0], [1, 1, 1], CLAY),
      shape(new THREE.CylinderGeometry(0.76, 0.76, 0.05, 24), [0, 1.18, 0], [0, 0, 0], [1, 1, 1], SOIL),
      shape(foliage(rnd, new THREE.Vector3(0, 1.45, 0), 0.5, 150, [0x3c5828, 0x4a6a30, 0x32481f]), [0, 0, 0], [0, 0, 0], [1, 1, 1], 1),
    ];
  }

  // A wooden toy block with a painted border and a shape on each face we see.
  function cube(size, x, y, yaw, rnd) {
    const { roundBox } = kit();
    const paints = [RED, BLUE, 0x3e6a3a, 0xb87c1c], half = size / 2;
    const parts = [shape(roundBox(size, size, size, size * 0.09), [0, 0, 0], [0, 0, 0], [1, 1, 1], WOOD)];
    const faces = [[0, 0, 0], [-PI / 2, 0, 0], [0, PI / 2, 0], [0, -PI / 2, 0]]; // front, top, sides
    for (const turn of faces) {
      const paint = paints[Math.floor(rnd() * paints.length)], sides = [3, 4, 16][Math.floor(rnd() * 3)];
      const face = [];
      for (const s of [-1, 1]) {
        face.push(slab(size * 0.78, size * 0.09, 0.02, [0, s * size * 0.34, half], [0, 0, 0], paint));
        face.push(slab(size * 0.09, size * 0.78, 0.02, [s * size * 0.34, 0, half], [0, 0, 0], paint));
      }
      face.push(shape(new THREE.CylinderGeometry(size * 0.22, size * 0.22, 0.02, sides), [0, 0, half], [PI / 2, 0, 0], [1, 1, 1], paint));
      const spin = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn));
      parts.push(...face.map((p) => ({ ...p, matrix: spin.clone().multiply(p.matrix) })));
    }
    const move = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, 0);
    return parts.map((p) => ({ ...p, matrix: move.clone().multiply(p.matrix) }));
  }

  function block(rnd) {
    const parts = cube(0.82, 0, 0.41, (rnd() - 0.5) * 1.3, rnd);
    if (rnd() < 0.25) parts.push(...cube(0.6, 0.05, 1.12, (rnd() - 0.5) * 1.2, rnd));
    return parts;
  }

  // A rubber ball: a band round the middle and a star on each half.
  function ball() {
    const paint = (x, y) => (Math.abs(y) < 0.17 ? CREAM : Math.abs(y) < 0.23 ? GOLD : y > 0 ? RED : BLUE);
    return [shape(painted(0.88, 36, paint), [0, 0.88, 0], [0.2, 0, 1.05], [1, 1, 1], 1)];
  }

  // Wax crayons dropped across one another, each in its paper wrapper. Low enough
  // to shoot over.
  function crayons(rnd) {
    const { rod } = kit(), parts = [];
    const spin = rnd() * PI, first = Math.floor(rnd() * CRAYONS.length);
    for (let k = 0; k < 3; k++) {
      const a = spin + k * 1.05 + rnd() * 0.5, c = Math.cos(a), s = Math.sin(a), y = 0.09 + k * 0.05;
      const x = (rnd() - 0.5) * 0.2, z = (k - 1) * 0.2, colour = CRAYONS[(first + k) % CRAYONS.length];
      const at = (along) => [x + c * along, y, z + s * along];
      const band = (from, to, r, paint) => parts.push(...rod(at(from), at(to), r, r, paint, true));
      band(-0.42, 0.24, 0.095, colour);
      band(-0.3, -0.24, 0.1, WRAPPER);
      band(0.1, 0.16, 0.1, WRAPPER);
      parts.push(...rod(at(0.24), at(0.44), 0.08, 0.015, colour, true));
    }
    return parts;
  }

  // A low run of clay brick wall along x, two courses with their mortar joints.
  function brick(rnd) {
    const pick = () => BRICKS[Math.floor(rnd() * BRICKS.length)], MORTAR = 0xa09482;
    const lay = (w, x, y) => slab(w, 0.19, 0.34, [x, y, 0], [0, 0, 0], pick());
    return [
      lay(0.47, -0.25, 0.095), lay(0.47, 0.25, 0.095),
      slab(1, 0.045, 0.31, [0, 0.21, 0], [0, 0, 0], MORTAR),
      lay(0.22, -0.375, 0.32), lay(0.47, 0, 0.32), lay(0.22, 0.375, 0.32),
      ...[-0.25, 0.25].map((x) => slab(0.035, 0.17, 0.3, [x, 0.32, 0], [0, 0, 0], MORTAR)),
      slab(0.035, 0.17, 0.3, [0, 0.095, 0], [0, 0, 0], MORTAR),
    ];
  }

  // Log-roll lawn edging: stubby stakes side by side, bound with wire, reaching
  // from the middle of the tile toward each side it joins. They are round, so it
  // reads whichever way it runs.
  function fence(rnd, [west, east, north, south]) {
    const none = !(west || east || north || south);
    const arms = [[west || none, -1, 0], [east || none, 1, 0], [north, 0, -1], [south, 0, 1]].filter(([on]) => on);
    const parts = [];
    const stake = (x, z) => {
      const high = 0.72 + rnd() * 0.2, bark = STAKES[Math.floor(rnd() * STAKES.length)];
      parts.push(shape(new THREE.CylinderGeometry(0.075, 0.075, high, 10), [x, high / 2, z], [0, 0, 0], [1, 1, 1], bark));
      parts.push(shape(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), [x, high + 0.01, z], [0, 0, 0], [1, 1, 1], SAWN));
    };
    stake(0, 0);
    for (const [, dx, dz] of arms) {
      // Down the map they step from side to side, or the run would be a thin rod.
      [0.14, 0.28, 0.42].forEach((d, n) => stake(dx * d + (dz ? (n % 2 ? -0.09 : 0.09) : 0), dz * d));
      parts.push(slab(dx ? 0.5 : 0.17, 0.04, dz ? 0.5 : 0.17, [dx * 0.25, 0.46, dz * 0.25], [0, 0, 0], WIRE));
    }
    return parts;
  }

  function sprinkler() {
    const { rod, ball: knob } = kit();
    return [
      shape(new THREE.CylinderGeometry(0.3, 0.36, 0.1, 20), [0, 0.05, 0], [0, 0, 0], [1, 1, 1], 0x56625c),
      ...rod([0, 0.08, 0], [0, 0.32, 0], 0.075, 0.06, TIN),
      ...rod([-0.34, 0.33, -0.08], [0.34, 0.33, 0.08], 0.04, 0.04, 0x96a098),
      knob(0.075, [-0.35, 0.33, -0.08], GOLD), knob(0.075, [0.35, 0.33, 0.08], GOLD),
      knob(0.09, [0, 0.36, 0], RED),
    ];
  }

  // A watering can, spout to the east.
  function can() {
    const { rod, lathe } = kit();
    const hoop = (r, pos, rot, arc) => shape(new THREE.TorusGeometry(r, 0.075, 8, 28, arc), pos, rot, [1, 1, 1], 0x5e6c66);
    return [
      lathe([[0.001, 0], [0.7, 0], [0.74, 0.08], [0.68, 1.12], [0.76, 1.16], [0.74, 1.26], [0.66, 1.2]],
        [-0.3, 0, 0], [0, 0, 0], [1, 1, 1], TIN),
      shape(new THREE.CylinderGeometry(0.66, 0.66, 0.04, 24), [-0.3, 1.14, 0], [0, 0, 0], [1, 1, 1], 0x1c2624),
      shape(new THREE.TorusGeometry(0.72, 0.045, 6, 32), [-0.3, 0.3, 0], [PI / 2, 0, 0], [1, 1, 1], 0x8c9a90),
      hoop(0.62, [-0.3, 1.2, 0], [0, 0, 0], PI),
      hoop(0.4, [-0.98, 0.72, 0], [0, 0, PI / 2], PI),
      ...rod([0.3, 0.42, 0], [1.22, 1.22, 0], 0.17, 0.085, TIN),
      shape(new THREE.CylinderGeometry(0.22, 0.09, 0.24, 18), [1.3, 1.29, 0], [0, 0, -0.86], [1, 1, 1], 0x8c9a90),
    ];
  }

  // 'marble' is the rules' name for the low scatter drawn here as crayons.
  const PROPS = { flower, pot, block, ball, marble: crayons, brick, fence, sprinkler, can };

  // ---------- the doghouse ----------
  // Boarded walls, an arched door and a pitched roof, all in separate pieces so
  // that a blast can take some out, like the log buildings.
  function doghouse() {
    const { rod, ball: knob } = kit();
    const chunks = [], HALF = 1.2, HIGH = 0.27, DOOR = 0.43;
    const chunk = (kind, wall, at, parts, more) => chunks.push({ kind, wall, at, parts, along: 'x', ...more });
    const boards = (wall, along, fixed, from, to, course) => {
      const count = Math.ceil((to - from) / 0.5), size = (to - from) / count, y = HIGH * (course + 0.5);
      for (let k = 0; k < count; k++) {
        const mid = from + size * (k + 0.5), at = along === 'x' ? [mid, y, fixed] : [fixed, y, mid];
        chunk('plank', wall, at, [slab(along === 'x' ? size - 0.012 : 0.11, HIGH - 0.025, along === 'x' ? 0.11 : size - 0.012,
          at, [0, 0, 0], BOARDS[(course + k) % 2])], { along, course });
      }
    };
    for (let course = 0; course < 5; course++) {
      boards('back', 'x', -HALF, -HALF, HALF, course);
      if (course < 4) {
        boards('front', 'x', HALF, -HALF, -DOOR, course);
        boards('front', 'x', HALF, DOOR, HALF, course);
      } else boards('front', 'x', HALF, -HALF, HALF, course);
      for (const side of [-1, 1]) boards('side', 'z', side * HALF, -HALF, HALF, course);
    }
    for (const x of [-HALF, HALF]) {
      for (const z of [-HALF, HALF]) chunk('plank', 'post', [x, 0.68, z], [slab(0.15, 1.36, 0.15, [x, 0.68, z], [0, 0, 0], CREAM)]);
    }
    // The door: dark inside, under an arch of trim, with a bone over it.
    chunk('door', 'front', [0, 0.5, HALF], [
      slab(DOOR * 2, 0.66, 0.04, [0, 0.33, HALF - 0.08], [0, 0, 0], 0x140e0a),
      shape(new THREE.CircleGeometry(DOOR, 24, 0, PI), [0, 0.66, HALF - 0.05], [0, 0, 0], [1, 1, 1], 0x140e0a),
      shape(new THREE.TorusGeometry(DOOR, 0.065, 8, 24, PI), [0, 0.66, HALF + 0.05], [0, 0, 0], [1, 1, 1], CREAM),
      slab(0.09, 0.66, 0.1, [-DOOR, 0.33, HALF + 0.05], [0, 0, 0], CREAM),
      slab(0.09, 0.66, 0.1, [DOOR, 0.33, HALF + 0.05], [0, 0, 0], CREAM),
    ]);
    chunk('plank', 'front', [0, 1.23, HALF + 0.1], [
      ...rod([-0.15, 1.24, HALF + 0.09], [0.15, 1.24, HALF + 0.09], 0.04, 0.04, PETAL),
      ...[-1, 1].flatMap((s) => [-1, 1].map((t) => knob(0.052, [s * 0.16, 1.24 + t * 0.043, HALF + 0.09], PETAL))),
    ]);
    const gable = new THREE.Shape([[-HALF, 0], [HALF, 0], [0, 0.76]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const z of [-HALF, HALF]) {
      chunk('gable-dog', 'gable', [0, 1.62, z], [shape(new THREE.ExtrudeGeometry(gable, { depth: 0.11, bevelEnabled: false }),
        [0, HIGH * 5, z - 0.055], [0, 0, 0], [1, 1, 1], BOARDS[0])]);
    }
    const RIDGE = 2.18, EAVE = 1.28, OUT = 1.52, tilt = Math.atan2(RIDGE - EAVE, OUT), long = Math.hypot(OUT, RIDGE - EAVE);
    for (const side of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        const t = (row + 0.5) / 3, x = side * OUT * t, y = RIDGE - (RIDGE - EAVE) * t + 0.03 + row * 0.012;
        for (let k = 0; k < 4; k++) {
          const z = -1.08 + k * 0.72;
          chunk('slat-dog', 'roof', [x, y, z], [
            slab(long / 3 + 0.04, 0.085, 0.71, [x, y, z], [0, 0, -side * tilt], ROOF[(row + k) % 2]),
            slab(0.045, 0.1, 0.71, [x + side * Math.cos(tilt) * long / 6, y - Math.sin(tilt) * long / 6 + 0.012, z], [0, 0, -side * tilt], 0x4a120c),
          ], { along: 'z' });
        }
      }
    }
    for (let k = 0; k < 4; k++) {
      const z = -1.08 + k * 0.72;
      chunk('slat-dog', 'roof', [0, RIDGE + 0.08, z], [slab(0.16, 0.1, 0.72, [0, RIDGE + 0.075, z], [0, 0, 0], 0xa8442e)], { along: 'z' });
    }
    return chunks;
  }

  // What shows through the holes: a bed of straw and a full bowl.
  function kennel() {
    const { lathe } = kit();
    const parts = [];
    for (let n = 0; n < 40; n++) {
      const a = n * 2.4, r = 0.11 * Math.sqrt(n);
      parts.push(slab(0.34, 0.03, 0.04, [Math.cos(a) * r - 0.2, 0.05 + (n % 3) * 0.018, Math.sin(a) * r - 0.2], [0, n * 1.7, 0],
        n % 2 ? 0xc09a48 : 0xa07c34));
    }
    parts.push(lathe([[0.001, 0.02], [0.32, 0.02], [0.24, 0.2], [0.18, 0.2], [0.16, 0.12], [0.001, 0.12]],
      [0.55, 0, 0.55], [0, 0, 0], [1, 1, 1], RED));
    return parts;
  }

  // ---------- pieces ----------
  // What each thing flies apart into: [piece, how many, how far about, how high].
  const SHARDS = {
    flower: [['petal', 9, 0.6, 1.3], ['stem', 2, 0.3, 0.6]],
    pot: [['clay', 16, 1.6, 1.1], ['soil', 6, 1.0, 1.2], ['leaves', 5, 0.8, 1.6]],
    block: [['wood', 6, 0.6, 0.6]],
    ball: [['rubber', 14, 1.4, 1.5]],
    marble: [['wax', 5, 0.6, 0.3]],
    brick: [['brick', 5, 0.7, 0.4]],
    fence: [['stake', 7, 0.8, 0.8]],
    sprinkler: [['tin', 4, 0.5, 0.3]],
    can: [['tin', 16, 2.0, 1.3]],
  };

  function shards(type, i, rnd) {
    const { W } = window.Sim, [w, d] = window.Sim.FOOTPRINT[type] || [1, 1];
    const x = (i % W) + w / 2, z = Math.floor(i / W) + d / 2;
    return SHARDS[type].flatMap(([kind, count, reach, high]) => Array.from({ length: count }, () => ({
      kind, x: x + (rnd() - 0.5) * reach, y: 0.1 + rnd() * high, z: z + (rnd() - 0.5) * reach, yaw: rnd() * PI,
    })));
  }

  // A single loose piece, centred.
  const DEBRIS = {
    petal: () => [round(0.11, [0, 0, 0], [0, 0, 0], [1.7, 0.35, 0.75], PETAL), round(0.05, [0.13, 0, 0], [0, 0, 0], [1, 0.6, 1], GOLD)],
    stem: () => kit().rod([-0.22, 0, 0], [0.22, 0, 0], 0.05, 0.04, STEM),
    clay: () => [slab(0.3, 0.08, 0.24, [0, 0, 0], [0, 0, 0.25], CLAY), slab(0.16, 0.08, 0.2, [0.17, 0.05, 0.03], [0, 0.6, -0.4], 0x8c4626)],
    soil: () => [shape(new THREE.IcosahedronGeometry(0.14, 0), [0, 0, 0], [0.4, 0.8, 0], [1.2, 0.7, 1], SOIL)],
    wood: () => [slab(0.34, 0.26, 0.3, [0, 0, 0], [0, 0, 0], WOOD), slab(0.36, 0.08, 0.31, [0, 0.1, 0], [0, 0, 0], RED)],
    rubber: () => [slab(0.34, 0.06, 0.28, [-0.09, 0, 0], [0, 0, 0.45], RED), slab(0.24, 0.06, 0.28, [0.17, 0, 0], [0, 0, -0.35], CREAM)],
    wax: () => [...kit().rod([-0.16, 0, 0], [0.1, 0, 0], 0.09, 0.09, CRAYONS[0], true),
      ...kit().rod([-0.08, 0, 0], [-0.02, 0, 0], 0.095, 0.095, WRAPPER), ...kit().rod([0.1, 0, 0], [0.24, 0, 0], 0.075, 0.015, CRAYONS[0])],
    brick: () => [slab(0.42, 0.22, 0.36, [0, 0, 0], [0, 0, 0], BRICKS[0])],
    stake: () => [...kit().rod([-0.27, 0, 0], [0.27, 0, 0], 0.075, 0.075, STAKES[0], true),
      ...kit().rod([0.27, 0, 0], [0.29, 0, 0], 0.06, 0.06, SAWN, true)],
    tin: () => [slab(0.34, 0.05, 0.3, [0, 0, 0], [0, 0, 0.3], TIN), slab(0.2, 0.05, 0.3, [0.22, 0.04, 0], [0, 0, -0.5], 0x5e6c66)],
    plank: () => [slab(0.48, 0.1, 0.25, [0, 0, 0], [0, 0, 0], BOARDS[0]), slab(0.06, 0.11, 0.26, [0.17, 0, 0], [0, 0, 0], BOARDS[1])],
  };

  // ---------- what lies flat ----------
  // The pool's rim, the sandbox, the hose and the tools, drawn into the ground.
  function lying(map) {
    const { rod, merge, solid, ball: knob } = kit();
    const parts = [];
    if (map.pool) { // fat round sections of two colours
      const { x, z, rx, rz } = map.pool, count = 36;
      const at = (k) => [x + Math.cos((k / count) * PI * 2) * rx, 0.14, z + Math.sin((k / count) * PI * 2) * rz];
      for (let k = 0; k < count; k++) {
        const colour = k % 6 < 3 ? BLUE : CREAM;
        parts.push(...rod(at(k), at(k + 1), 0.2, 0.2, colour), knob(0.2, at(k), colour));
      }
    }
    if (map.sandbox) {
      const { x, z, w, d } = map.sandbox;
      for (const [cx, cz, across] of [[x + w / 2, z, true], [x + w / 2, z + d, true], [x, z + d / 2, false], [x + w, z + d / 2, false]]) {
        parts.push(slab(across ? w : 0.3, 0.2, across ? 0.3 : d, [cx, 0.1, cz], [0, 0, 0], 0x86603a));
      }
      for (const cx of [x, x + w]) {
        for (const cz of [z, z + d]) parts.push(slab(0.5, 0.28, 0.5, [cx, 0.14, cz], [0, 0, 0], 0x9a7248));
      }
      // A spade somebody left in the sand.
      parts.push(...rod([x + 1.1, 0.09, z + 1.2], [x + 2.2, 0.09, z + 1.7], 0.08, 0.08, RED),
        slab(0.55, 0.07, 0.5, [x + 2.5, 0.06, z + 1.84], [0, -0.43, 0], RED), knob(0.16, [x + 1.05, 0.1, z + 1.18], RED));
    }
    const curve = new THREE.CatmullRomCurve3(map.hose.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
    parts.push(shape(new THREE.TubeGeometry(curve, 320, 0.13, 8), [0, 0, 0], [0, 0, 0], [1, 1, 1], 0x8a7426));
    for (const tool of map.tools) {
      const c = Math.cos(tool.yaw), s = Math.sin(tool.yaw);
      const at = (along, across, y = 0.1) => [tool.x + c * along - s * across, y, tool.z + s * along + c * across];
      if (tool.kind === 'rake') {
        parts.push(...rod(at(-1.8, 0), at(1.5, 0), 0.085, 0.085, WOOD), ...rod(at(1.5, -0.75), at(1.5, 0.75), 0.09, 0.09, TIN, true));
        for (let k = -3; k <= 3; k++) parts.push(...rod(at(1.5, k * 0.23), at(1.92, k * 0.23), 0.045, 0.02, TIN));
      } else {
        parts.push(...rod(at(-1.1, 0), at(-0.35, 0), 0.14, 0.12, RED, true), ...rod(at(-0.35, 0), at(0, 0), 0.06, 0.06, TIN),
          shape(new THREE.ConeGeometry(0.34, 1.05, 3), at(0.5, 0, 0.07), [PI / 2, 0, -tool.yaw + PI / 2], [1, 1, 0.16], TIN));
      }
    }
    const mesh = new THREE.Mesh(merge(parts), solid);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  // ---------- where things lie flat ----------
  // Boxes [x0, z0, x1, z1] round everything `lying` draws.
  function lyingBoxes({ pool, sandbox, hose, tools }) {
    const boxes = [];
    if (pool) boxes.push([pool.x - pool.rx - 0.3, pool.z - pool.rz - 0.3, pool.x + pool.rx + 0.3, pool.z + pool.rz + 0.3]);
    if (sandbox) boxes.push([sandbox.x - 0.4, sandbox.z - 0.4, sandbox.x + sandbox.w + 0.4, sandbox.z + sandbox.d + 0.4]);
    for (let k = 1; k < hose.length; k++) {
      const a = hose[k - 1], b = hose[k];
      boxes.push([Math.min(a.x, b.x) - 1, Math.min(a.z, b.z) - 1, Math.max(a.x, b.x) + 1, Math.max(a.z, b.z) + 1]);
    }
    for (const t of tools) boxes.push([t.x - 2.5, t.z - 2.5, t.x + 2.5, t.z + 2.5]);
    return boxes;
  }

  window.Kinds.SETTINGS.yard.debris = [...Object.keys(DEBRIS), 'slat-dog', 'gable-dog'];
  window.YardModels = { PROPS, DEBRIS, shards, doghouse, kennel, lying, lyingBoxes };
})();
